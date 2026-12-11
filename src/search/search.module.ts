import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ElasticsearchService } from '@nestjs/elasticsearch';

import { UsersModule } from '@/users/users.module';
import { SearchController } from './search.controller';
import { SearchService } from './search.service';
import { RedisModule } from '@/redis/redis.module';

@Module({
  imports: [UsersModule, RedisModule, ConfigModule],
  controllers: [SearchController],
  providers: [
    {
      provide: ElasticsearchService,
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const node = configService.get<string>('ELASTICSEARCH_HOST');
        if (!node) return null;

        return new ElasticsearchService({
          node,
          auth: {
            username: configService.get<string>('ELASTICSEARCH_USERNAME'),
            password: configService.get<string>('ELASTICSEARCH_PASSWORD'),
          },
        });
      },
    },
    SearchService,
  ],
})
export class SearchModule {}
