import {
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { SignInDto } from './dto/signIn.auth.dto';
import { UsersService } from 'src/users/users.service';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { RedisService } from 'src/redis/redis.service';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { RedisAuthService } from 'src/redis/auth/redis-auth.service';
import { Provider, User, UserRole } from 'src/users/entity/user.entity';
import { GoogleUser } from 'src/connect/google.strategy';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly redisService: RedisService,
    private readonly redisAuthService: RedisAuthService,
    private readonly configService: ConfigService,
  ) {}

  // 이메일 로그인
  async signInWithCredentials(signInDto: SignInDto) {
    // ── 1. Redis 연결 확인 ───────────────────────────
    if (!this.redisService.getClient()) {
      throw new ServiceUnavailableException(
        'Server is temporarily unavailable. Please try again later.',
      );
    }

    const { email, password } = signInDto;

    const user = await this.usersService.validateUserByEmailAndPassword(
      email,
      password,
    );

    // ── 2. 토큰 생성 및 저장 ───────────────────────────
    const payload = { id: user.id, role: user.role };
    const refresh_token = await this.issueRefreshToken(payload);

    return refresh_token;
  }

  // 콜백 -> google OAuth 로그인
  async googleLogin(googleUser: GoogleUser) {
    const { email, username } = googleUser;

    let user: User;
    try {
      user = await this.usersService.findUserByEmail(email);
    } catch (e) {
      if (e instanceof NotFoundException) {
        const newUserResult = await this.usersService.create({
          email,
          username,
          nickname: username,
          provider: Provider.GOOGLE,
          role: UserRole.COMMON,
          verified: true,
        });
        user = await this.usersService.findUserById(newUserResult.id);
      } else {
        throw e;
      }
    }

    const payload = { id: user.id, role: user.role };
    // 리프레시 토큰 생성
    const refreshToken = await this.issueRefreshToken(payload);

    return refreshToken;
  }

  // 공통 로그인 처리 - 리프레시 토큰 생성 & 레디스에 저장
  async issueRefreshToken(payload: { id: number; role: UserRole }) {
    const refresh_token = await this.generateToken(payload, 'refresh');

    await this.redisAuthService.saveRefreshToken(payload.id, refresh_token);

    return refresh_token;
  }

  // 리프레시 토큰 기준으로
  // 새로운 액세스 + 리프레시 토큰 발급
  async refreshToken({ refreshToken }: RefreshTokenDto) {
    // ── 1. JWT 유효성 검사 (서명·만료 확인) ───────────────────────
    let decoded: { id: number; role: UserRole; exp?: number; iat?: number };

    try {
      decoded = await this.jwtService.verifyAsync(refreshToken, {
        secret: this.configService.get<string>('JWT_REFRESH_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    // ── 2. 사용자 존재 여부 확인 ──────────────────────────────────
    const user = await this.usersService.findUserById(decoded.id);

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    // ── 3. Redis 연결 확인 ──────────────────────────────────────
    if (!this.redisService.getClient()) {
      throw new ServiceUnavailableException('Redis is not connected');
    }

    // ── 4. Redis 토큰 일치 확인 ─────────────────────────────────
    const stored = await this.redisAuthService.getRefreshToken(decoded.id);

    if (!stored || stored !== refreshToken) {
      await this.redisAuthService.deleteRefreshToken(decoded.id);
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    // ── 5. 새 토큰 발급 및 Redis 저장 ───────────────────────────
    const cleanPayload = { id: decoded.id, role: decoded.role };

    const [access_token, newRefreshToken] = await Promise.all([
      this.generateToken(cleanPayload, 'access'),
      this.generateToken(cleanPayload, 'refresh'),
    ]);

    await this.redisAuthService.saveRefreshToken(decoded.id, newRefreshToken);

    return { access_token, refresh_token: newRefreshToken };
  }

  async logout(refreshToken: string): Promise<void> {
    try {
      const payload = this.jwtService.decode(refreshToken);
      if (payload && payload.id) {
        await this.redisAuthService.deleteRefreshToken(payload.id);
      }
    } catch (e) {
      console.error('Logout failed:', e);
    }
  }

  private async generateToken(
    payload: { id: number; role: UserRole },
    type: 'access' | 'refresh',
  ) {
    const secret = this.configService.get<string>(
      type === 'access' ? 'JWT_ACCESS_SECRET' : 'JWT_REFRESH_SECRET',
    );

    const expiresIn = type === 'access' ? '15m' : '7d';

    return this.jwtService.signAsync(payload, { secret, expiresIn });
  }
}
