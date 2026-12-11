import {
  HttpException,
  Injectable,
  InternalServerErrorException,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { SignInDto } from './dto/sign-in.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { UsersService } from '@/users/users.service';
import { RedisAuthService } from '@/redis/auth/redis-auth.service';
import { GoogleUser } from '@/auth/google.strategy';
import { Provider, UserRole } from '@/users/users.constants';
import { TokenService } from '@/token/token.service';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly usersService: UsersService,
    private readonly redisAuthService: RedisAuthService,
    private readonly tokenService: TokenService,
  ) {}

  /**
   * [일반 로그인]
   * @returns access_token, refresh_token
   */
  async signIn(signInDto: SignInDto) {
    const { email, password } = signInDto;

    const user = await this.usersService.validateCredentials(email, password);

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    return await this.tokenService.issueTokens({
      id: user.id,
      role: user.role,
    });
  }

  /**
   * [구글 로그인]
   */
  async googleAuth(googleUser: GoogleUser) {
    const { email, username } = googleUser;

    let user = await this.usersService.findUserByEmail(email);

    if (!user) {
      user = await this.usersService.create({
        email,
        username,
        nickname: username,
        provider: Provider.GOOGLE,
        role: UserRole.USER,
        verified: true,
      });
    }

    return await this.tokenService.issueTokens({
      id: user.id,
      role: user.role,
    });
  }

  /**
   * [토큰 갱신 로직]
   * - 기존 리프레시 토큰을 검증하고 새로운 액세스/리프레시 토큰을 발급
   */
  async refreshToken({ refreshToken }: RefreshTokenDto) {
    let decoded;
    try {
      decoded = await this.tokenService.verifyToken(refreshToken, 'refresh');
    } catch (e) {
      if (e instanceof HttpException) throw e;
      throw new InternalServerErrorException(
        e instanceof Error ? e.message : String(e),
      );
    }

    const stored = await this.redisAuthService.getRefreshToken(decoded.id);
    if (!stored || stored !== refreshToken) {
      this.logger.warn(
        `RefreshToken: Mismatch for user ${decoded.id}. Potential reuse attempt.`,
      );
      await this.redisAuthService.deleteRefreshToken(decoded.id);
      throw new UnauthorizedException('Refresh token mismatch or already used');
    }

    const user = await this.usersService.getOne(decoded.id);
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    return await this.tokenService.issueTokens({
      id: user.id,
      role: user.role,
    });
  }

  /**
   * [로그아웃]
   */
  async signOut(refreshToken: string): Promise<void> {
    if (!refreshToken) return;

    try {
      const decoded = await this.tokenService.verifyToken(
        refreshToken,
        'refresh',
      );
      await this.redisAuthService.deleteRefreshToken(decoded.id);
    } catch (e) {
      if (e instanceof HttpException) throw e;
      throw new InternalServerErrorException(
        e instanceof Error ? e.message : String(e),
      );
    }
  }
}
