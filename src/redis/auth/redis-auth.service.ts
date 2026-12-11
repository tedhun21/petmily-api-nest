import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { RedisService } from '../redis.service';

@Injectable()
export class RedisAuthService {
  private readonly logger = new Logger(RedisAuthService.name);
  private readonly TTL_SECONDS = 60 * 60 * 24 * 7; // 7일

  constructor(private readonly redisService: RedisService) {}

  /**
   * [리프레시 토큰 저장]
   * - 일반 로그인, 구글 로그인 등 모든 인증 방식의 토큰을 하나의 키로 통합 관리합니다.
   */
  async saveRefreshToken(userId: number, token: string) {
    try {
      // 자료구조: String
      await this._getCheckedClient().set(
        this._getKey(userId),
        token,
        'EX',
        this.TTL_SECONDS,
      );
    } catch (error) {
      this.logAndThrow(error, 'save refresh token');
    }
  }

  /**
   * [리프레시 토큰 조회]
   */
  async getRefreshToken(userId: number): Promise<string | null> {
    try {
      // 자료구조: String
      return await this._getCheckedClient().get(this._getKey(userId));
    } catch (error) {
      this.logAndThrow(error, 'read refresh token');
    }
  }

  /**
   * [리프레시 토큰 삭제]
   */
  async deleteRefreshToken(userId: number) {
    try {
      // 자료구조: String
      await this._getCheckedClient().del(this._getKey(userId));
    } catch (error) {
      this.logAndThrow(error, 'delete refresh token');
    }
  }

  /** @InternalHelper
   * Redis 클라이언트 가용성 체크
   */
  private _getCheckedClient() {
    const redisClient = this.redisService.getClient();
    if (!redisClient) {
      throw new ServiceUnavailableException('Redis client is not available.');
    }
    return redisClient;
  }

  /** @InternalHelper
   * 리프레시 토큰 키 생성 규칙
   */
  private _getKey(userId: number): string {
    return `refreshToken:${userId}`;
  }

  private logAndThrow(error: unknown, action: string): never {
    const message = error instanceof Error ? error.message : String(error);
    this.logger.error(`Failed to ${action}: ${message}`);
    throw new ServiceUnavailableException('Redis service is unavailable.');
  }
}
