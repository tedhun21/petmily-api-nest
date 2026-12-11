import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { UserRole } from '@/users/users.constants';
import { RedisAuthService } from '@/redis/auth/redis-auth.service';

@Injectable()
export class TokenService {
  private readonly logger = new Logger(TokenService.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly redisAuthService: RedisAuthService,
  ) {}

  /**
   * [액세스 토큰 단독 발급]
   */
  async issueAccessToken(payload: {
    id: number;
    role: UserRole;
  }): Promise<string> {
    return this._generateToken(payload, 'access');
  }

  /**
   * [리프레시 토큰 단독 발급]
   * - 토큰 생성 후 Redis에 즉시 저장합니다.
   * - Redis 장애 시에도 토큰은 발급하되 로그를 남깁니다.
   */
  async issueRefreshToken(payload: {
    id: number;
    role: UserRole;
  }): Promise<string> {
    const refresh_token = await this._generateToken(payload, 'refresh');

    try {
      await this.redisAuthService.saveRefreshToken(payload.id, refresh_token);
    } catch (e) {
      const errorMessage = e instanceof Error ? e.message : String(e);
      this.logger.error(
        `❌ Failed to save refresh token to Redis for user ${payload.id}: ${errorMessage}`,
      );
    }

    return refresh_token;
  }

  /**
   * [토큰 세트 발급]
   * - 액세스와 리프레시 토큰을 모두 생성하고 리프레시 토큰은 Redis에 저장합니다.
   */
  async issueTokens(payload: { id: number; role: UserRole }) {
    const [access_token, refresh_token] = await Promise.all([
      this.issueAccessToken(payload),
      this.issueRefreshToken(payload),
    ]);

    return { access_token, refresh_token };
  }

  /**
   * [토큰 검증]
   */
  async verifyToken(token: string, type: 'access' | 'refresh') {
    const secret = this.configService.get<string>(
      type === 'access' ? 'JWT_ACCESS_SECRET' : 'JWT_REFRESH_SECRET',
    );

    try {
      return await this.jwtService.verifyAsync<{ id: number; role: UserRole }>(
        token,
        { secret },
      );
    } catch {
      throw new UnauthorizedException(`Invalid or expired ${type} token`);
    }
  }

  /**
   * [리프레시 토큰 삭제]
   */
  async deleteRefreshToken(userId: number) {
    try {
      await this.redisAuthService.deleteRefreshToken(userId);
    } catch (e) {
      const errorMessage = e instanceof Error ? e.message : String(e);
      this.logger.error(
        `❌ Failed to delete refresh token from Redis for user ${userId}: ${errorMessage}`,
      );
    }
  }

  /** @InternalHelper
   * JWT 생성 로직 공통화
   */
  private async _generateToken(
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
