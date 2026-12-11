import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from '../redis.service';
import { getLocations } from '@/common/location/location.utils';

@Injectable()
export class RedisLocationService {
  private readonly logger = new Logger(RedisLocationService.name);
  constructor(private readonly redisService: RedisService) {}

  // 서버 시작시에 locations 데이터 등록
  async seedLocations() {
    try {
      this.logger.log('🔄 Saving location data to Redis...');
      const redisClient = this.redisService.getClient();

      const locations = getLocations();
      const pipeline = redisClient.pipeline();

      locations.forEach(({ district, latitude, longitude }) => {
        pipeline.zadd('location:count', 0, district); // ZSET에 district만 저장
        pipeline.hset(
          'location:data',
          district,
          JSON.stringify({ latitude, longitude }),
        ); // HASH에 좌표 저장
      });

      await pipeline.exec();
      this.logger.log('✅ Location data saved to Redis');
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error(
        `❌ Failed to save location data to Redis: ${errorMessage}`,
      );
    }
  }

  // 특정 지역의  좌표 조회 (index: location:data => HSET)
  async getLocationCoord(key: string) {
    try {
      // 자료구조: Hash (location:data)
      const data = await this.redisService
        .getClient()
        .hget('location:data', key);
      return data ? JSON.parse(data) : null;
    } catch (error) {
      this.logger.warn(
        `Failed to read location coordinate: ${this.errorMessage(error)}`,
      );
      return null;
    }
  }

  // 특정 지역의 카운트 조회 (index === location:count => ZSET 자료구조)
  async getLocationCount(key: string) {
    try {
      // 자료구조: Sorted Set (location:count)
      return await this.redisService.getClient().zscore('location:count', key);
    } catch (error) {
      this.logger.warn(
        `Failed to read location count: ${this.errorMessage(error)}`,
      );
      return null;
    }
  }

  // 상위 count 조회
  async getLocationKey(size: number) {
    try {
      // 자료구조: Sorted Set (location:count)
      return await this.redisService
        .getClient()
        .zrevrange('location:count', 0, size - 1, 'WITHSCORES');
    } catch (error) {
      this.logger.warn(
        `Failed to read top locations: ${this.errorMessage(error)}`,
      );
      return [];
    }
  }

  // ZINCRBY
  async incrementLocationCount(
    location: string,
    increment = 1,
  ): Promise<number> {
    try {
      // 자료구조: Sorted Set (location:count)
      const result = await this.redisService
        .getClient()
        .zincrby('location:count', increment, location);
      return parseFloat(result);
    } catch (error) {
      this.logger.warn(
        `Failed to increment location count: ${this.errorMessage(error)}`,
      );
      return 0;
    }
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
