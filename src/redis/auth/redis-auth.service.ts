import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { RedisService } from '../redis.service';

@Injectable()
export class RedisAuthService {
  private readonly TTL_SECONDS = 60 * 60 * 24 * 7; // 7일

  constructor(private readonly redisService: RedisService) {}

  // Key - Value 구조

  async saveRefreshToken(userId: number, token: string) {
    const redisClient = this.redisService.getClient();

    if (!redisClient)
      throw new ServiceUnavailableException('Redis client is not available.');
    const key = `refreshToken:${userId}`;

    await redisClient.set(key, token, 'EX', this.TTL_SECONDS);
  }

  async getRefreshToken(userId: number) {
    const redisClient = this.redisService.getClient();
    if (!redisClient)
      throw new ServiceUnavailableException('Redis client is not available.');
    const key = `refreshToken:${userId}`;

    return await redisClient.get(key);
  }

  async deleteRefreshToken(userId: number) {
    const redisClient = this.redisService.getClient();
    if (!redisClient)
      throw new ServiceUnavailableException('Redis client is not available.');

    const key = `refreshToken:${userId}`;
    await redisClient.del(key);
  }

  async saveGoogleRefreshToken(userId: number, token: string) {
    const redisClient = this.redisService.getClient();
    if (!redisClient)
      throw new ServiceUnavailableException('Redis client is not available.');

    const key = `googleRefreshToken:${userId}`;
    await redisClient.set(key, token); // 구글 리프레시 토큰은 만료되지 않음
  }

  async getGoogleRefreshToken(userId: number) {
    const redisClient = this.redisService.getClient();
    if (!redisClient)
      throw new ServiceUnavailableException('Redis client is not available.');

    const key = `googleRefreshToken:${userId}`;
    return await redisClient.get(key);
  }

  async deleteGoogleRefreshToken(userId: number) {
    const redisClient = this.redisService.getClient();
    if (!redisClient)
      throw new ServiceUnavailableException('Redis client is not available.');

    const key = `googleRefreshToken:${userId}`;
    await redisClient.del(key);
  }
}
