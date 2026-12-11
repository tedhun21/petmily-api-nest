import { Inject, Injectable, Logger } from '@nestjs/common';
import Redis from 'ioredis';

@Injectable()
export class RedisService {
  private readonly logger = new Logger(RedisService.name);

  constructor(@Inject('REDIS_CLIENT') private readonly redis: Redis) {}

  /**
   * 일반 데이터 작업용 (GET, SET, HINCRBY 등)
   */
  // 일반적인 데이터 조작 메인 클라이언트
  getClient(): Redis {
    return this.redis;
  }

  /**
   * 소켓 어댑터용 (Pub/Sub) 전용 클라이언트 쌍을 생성
   */
  getPubSubClients() {
    const pubClient = this.redis.duplicate({ lazyConnect: true });
    const subClient = this.redis.duplicate({ lazyConnect: true });

    return { pubClient, subClient };
  }
}
