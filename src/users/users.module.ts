import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { UploadsModule } from '@/uploads/uploads.module';
import { RedisModule } from '@/redis/redis.module';
import { User } from './entity/user.entity';
import { Verification } from './entity/verification.entity';
import { Paw } from './entity/paw.entity';
import { Client } from './entity/client.entity';
import { Petsitter } from './entity/petsitter.entity';
import { PawsController } from './paws.controller';
import { Review } from '@/reviews/entity/review.entity';
import { Reservation } from '@/reservations/entity/reservation.entity';
import { ReviewsModule } from '@/reviews/reviews.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      Verification,
      Paw,
      Client,
      Petsitter,
      Reservation,
      Review,
    ]),
    UploadsModule,
    RedisModule,
    ReviewsModule,
  ],
  controllers: [UsersController, PawsController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
