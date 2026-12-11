import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from '../redis.service';

@Injectable()
export class RedisChatService {
  private readonly logger = new Logger(RedisChatService.name);
  private readonly TTL_SECONDS = 60 * 60; // 1시간
  private readonly KEY_PREFIX = 'unread:message';

  constructor(private readonly redisService: RedisService) {}

  // Redis Hash
  // Key: unread_message:{userId}
  // Hash Field: {roomId}
  // Hash Value: count (type string)

  /**
   * 특정 채팅방의 안 읽은 메시지 카운트를 1 증가
   * hincrby 명령어는 필드가 없으면 0으로 시작하므로, 초기화와 증가가 한번에 처리
   * HEXPIRE: hash field 단위 TTL 설정 (Redis 7.4+)
   *   - FIELDS 1: 뒤에 오는 필드 개수
   *   - field: TTL을 설정할 필드명 (chatRoomId)
   */
  async incrementUnreadCount(userId: number, chatRoomId: number) {
    try {
      // 자료구조: Hash (unread:message:{userId})
      const redisClient = this.redisService.getClient();
      const hashKey = `${this.KEY_PREFIX}:${userId}`;
      const field = chatRoomId.toString();
      const pipeline = redisClient.pipeline();
      pipeline.hincrby(hashKey, field, 1);
      pipeline.call('HEXPIRE', hashKey, this.TTL_SECONDS, 'FIELDS', '1', field);
      await pipeline.exec();
    } catch (error) {
      this.logger.warn(
        `Failed to increment unread count: ${this.errorMessage(error)}`,
      );
    }
  }

  /**
   * 특정 채팅방의 안 읽은 메시지 카운트를 특정 값으로 설정
   * count가 0이라도 Redis에 저장하여 DB 조회를 방지 (TTL 적용)
   * HEXPIRE: hash field 단위 TTL 설정 (Redis 7.4+)
   *   - FIELDS 1: 뒤에 오는 필드 개수
   *   - field: TTL을 설정할 필드명 (chatRoomId)
   */
  async setUnreadCount(userId: number, chatRoomId: number, count: number) {
    try {
      // 자료구조: Hash (unread:message:{userId})
      const redisClient = this.redisService.getClient();
      const hashKey = `${this.KEY_PREFIX}:${userId}`;
      const field = chatRoomId.toString();
      const pipeline = redisClient.pipeline();
      pipeline.hset(hashKey, field, count.toString());
      pipeline.call('HEXPIRE', hashKey, this.TTL_SECONDS, 'FIELDS', '1', field);
      await pipeline.exec();
    } catch (error) {
      this.logger.warn(
        `Failed to set unread count: ${this.errorMessage(error)}`,
      );
    }
  }

  // 특정 채팅방의 유저의 안 읽은 카운트 조회
  async getUnreadCount(userId: number, chatRoomId: number) {
    try {
      // 자료구조: Hash (unread:message:{userId})
      const count = await this.redisService
        .getClient()
        .hget(`${this.KEY_PREFIX}:${userId}`, chatRoomId.toString());
      return count ? parseInt(count, 10) : 0;
    } catch (error) {
      this.logger.warn(
        `Failed to read unread count: ${this.errorMessage(error)}`,
      );
      return 0;
    }
  }

  // 사용자의 모든 채팅방 안 읽은 카운트 조회
  async getAllUnreadCounts(userId: number): Promise<Record<string, number>> {
    try {
      // 자료구조: Hash (unread:message:{userId})
      const counts = await this.redisService
        .getClient()
        .hgetall(`${this.KEY_PREFIX}:${userId}`);
      return Object.fromEntries(
        Object.entries(counts).map(([chatRoomId, count]) => {
          const parsed = parseInt(count, 10);
          return [chatRoomId, Number.isNaN(parsed) ? 0 : parsed];
        }),
      );
    } catch (error) {
      this.logger.warn(
        `Failed to read all unread counts: ${this.errorMessage(error)}`,
      );
      return {};
    }
  }

  // 사용자의 총 안 읽은 메시지 수 계산
  async getTotalUnreadCount(userId: number): Promise<number> {
    const counts = await this.getAllUnreadCounts(userId);
    return Object.values(counts).reduce((total, count) => total + count, 0);
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
