import { Module } from '@nestjs/common';
import { RedisService } from './redis.service';
import { RedisChatService } from './chat/redis-chat.service';
import { RedisLocationService } from './location/redis-location.service';
import { RedisAuthService } from './auth/redis-auth.service';
import { ConfigModule, ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { RedisReviewService } from './review/redis-review.service';
import { getRedisUrl } from './redis.config';

@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: 'REDIS_CLIENT',
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        return new Redis(getRedisUrl(configService), {
          retryStrategy: (times) => (times <= 3 ? 1000 : null),
        });
      },
    },
    RedisService,
    RedisAuthService,
    RedisChatService,
    RedisLocationService,
    RedisReviewService,
  ],
  exports: [
    RedisService,
    RedisLocationService,
    RedisChatService,
    RedisAuthService,
    RedisReviewService,
  ],
})
export class RedisModule {}
