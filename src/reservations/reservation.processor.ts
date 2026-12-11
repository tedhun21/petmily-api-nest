import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Job } from 'bullmq';
import { Reservation, ReservationStatus } from './entity/reservation.entity';
import { Repository } from 'typeorm';

@Processor('reservation-cleanup')
export class ReservationCleanupProcessor extends WorkerHost {
  private readonly logger = new Logger(ReservationCleanupProcessor.name);
  constructor(
    @InjectRepository(Reservation)
    private readonly reservationsRepository: Repository<Reservation>,
  ) {
    super();
  }

  async process(job: Job<{ reservationId: number }>) {
    const { reservationId } = job.data;
    this.logger.log(
      `[Reservation Cleanup Job] Checking reservation #${reservationId}...`,
    );

    const reservation = await this.reservationsRepository.findOne({
      where: { id: reservationId },
    });

    if (!reservation) {
      this.logger.log(
        `[Reservation Cleanup Job] Reservation #${reservationId} not found.`,
      );
    }

    // 여전히 draft 상태라면 삭제
    if (reservation.status === ReservationStatus.DRAFT) {
      await this.reservationsRepository.delete(reservationId);
      this.logger.log(
        `[Reservation Cleanup Job] Deleted draft reservation #${reservationId} (expired after 10 minutes).`,
      );
    } else {
      this.logger.log(
        `[Reservation Cleanup Job] Reservation #${reservationId} is already in state "${reservation.status}". Skip deletion.`,
      );
    }
  }
}
