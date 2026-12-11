import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from '../redis.service';

export interface ReviewSummary {
  reviewCount: number;
  totalStarSum: number;
  averageStar: number | null;
}

@Injectable()
export class RedisReviewService {
  private readonly logger = new Logger(RedisReviewService.name);
  private readonly ttlSeconds = 300;

  constructor(private readonly redisService: RedisService) {}

  async getSummary(userId: number): Promise<ReviewSummary | null> {
    try {
      // 자료구조: String(JSON)
      const redisClient = this.redisService.getClient();
      const value = await redisClient.get(this.getKey(userId));
      return value ? (JSON.parse(value) as ReviewSummary) : null;
    } catch (error) {
      this.logger.warn(
        `Failed to read review cache: ${this.errorMessage(error)}`,
      );
      return null;
    }
  }

  async setSummary(userId: number, summary: ReviewSummary): Promise<void> {
    try {
      // 자료구조: String(JSON)
      const redisClient = this.redisService.getClient();
      await redisClient.set(
        this.getKey(userId),
        JSON.stringify(summary),
        'EX',
        this.ttlSeconds,
      );
    } catch (error) {
      this.logger.warn(
        `Failed to write review cache: ${this.errorMessage(error)}`,
      );
    }
  }

  async deleteSummary(userId: number): Promise<void> {
    try {
      // 자료구조: String(JSON)
      const redisClient = this.redisService.getClient();
      await redisClient.del(this.getKey(userId));
    } catch (error) {
      this.logger.warn(
        `Failed to delete review cache: ${this.errorMessage(error)}`,
      );
    }
  }

  private getKey(userId: number): string {
    return `review:summary:user:${userId}`;
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
