import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ReservationsModule } from '@/reservations/reservations.module';
import { UploadsModule } from '@/uploads/uploads.module';
import { JournalsController } from './journals.controller';
import { JournalsService } from './journals.service';
import { Journal } from './entity/journal.entity';
import { Reservation } from '@/reservations/entity/reservation.entity';
import { JournalActivity } from './entity/journal-activity.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Journal, JournalActivity, Reservation]),
    ReservationsModule,
    UploadsModule,
  ],
  controllers: [JournalsController],
  providers: [JournalsService],
})
export class JournalsModule {}
