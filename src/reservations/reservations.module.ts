import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ReservationsGateWay } from './reservations.gateway';
import { ReservationsController } from './reservations.controller';
import { ReservationsService } from './reservations.service';
import { KafkaModule } from '@/kafka/kafka.module';
import { Reservation } from './entity/reservation.entity';
import { BullModule } from '@nestjs/bullmq';
import { ReservationCleanupProcessor } from './reservation.processor';
import { JournalActivity } from '@/journals/entity/journal-activity.entity';
import { ReviewsModule } from '@/reviews/reviews.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Reservation, JournalActivity]),
    ReviewsModule,
    KafkaModule,
    BullModule.registerQueue({ name: 'reservation-cleanup' }),
  ],
  controllers: [ReservationsController],
  providers: [
    ReservationsService,
    ReservationsGateWay,
    ReservationCleanupProcessor,
  ],
  exports: [ReservationsService],
})
export class ReservationsModule {}
