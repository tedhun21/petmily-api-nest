import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ReviewsController } from './reviews.controller';
import { ReviewsService } from './reviews.service';
import { Review } from './entity/review.entity';
import { UploadsModule } from '@/uploads/uploads.module';
import { RedisModule } from '@/redis/redis.module';

@Module({
  imports: [TypeOrmModule.forFeature([Review]), UploadsModule, RedisModule],
  controllers: [ReviewsController],
  providers: [ReviewsService],
  exports: [ReviewsService],
})
export class ReviewsModule {}
