import { ConfigService } from '@nestjs/config';

export function getRedisUrl(configService: ConfigService): string {
  const url = configService.get<string>('REDIS_URL');
  if (!url) {
    throw new Error('REDIS_URL is not configured.');
  }

  const normalizedUrl = /^[a-z][a-z\d+.-]*:\/\//i.test(url)
    ? url
    : `redis://${url}`;
  const redisUrl = new URL(normalizedUrl);
  if (!['redis:', 'rediss:'].includes(redisUrl.protocol)) {
    throw new Error('REDIS_URL must use the redis:// or rediss:// protocol.');
  }

  const nodeEnv = configService.get<string>('NODE_ENV') ?? process.env.NODE_ENV;
  const token = configService.get<string>('REDIS_TOKEN');
  if (nodeEnv === 'prod' && token) {
    redisUrl.username = 'default';
    redisUrl.password = token;
  }

  return redisUrl.toString();
}
