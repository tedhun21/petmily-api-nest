import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ReservationsService } from './reservations.service';
import { ReservationStatus } from './entity/reservation.entity';

@Injectable()
export class ReservationsScheduler {
  private readonly logger = new Logger(ReservationsScheduler.name);

  constructor(
    private readonly reservationsService: ReservationsService,
    @InjectQueue('reservation')
    private readonly reservationQueue: Queue,
  ) {}

  // TODO
  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT, { timeZone: 'Asia/Seoul' })
  async scheduleDailyReservations() {
    this.logger.log('오늘의 돌봄 예약 스케줄링 작업을 시작합니다.');

    const limit = 1000;
    let page = 1;
    let hasMore = true;

    const now = Date.now();

    while (hasMore) {
      const { results, pagination } =
        await this.reservationsService.findForScheduler({
          status: [ReservationStatus.ACCEPTED],
          page,
          limit,
        });

      const hasNextPage = pagination.page < pagination.totalPages;

      if (!hasNextPage) {
        break;
      }

      // BullMQ에 한 번에 넣을 Job 배열 생성 (Map 활용)
      const jobs = results
        .map((reservation) => {
          const targetTime = new Date(reservation.startTime).getTime();
          const delay = targetTime - now;

          if (delay < 0) {
            this.logger.warn(
              `예약 ID ${reservation.id}번은 이미 시작 시간이 지났습니다.`,
            );
            return null; // 필터링용
          }

          return {
            name: 'start-pet-sitting',
            data: { reservationId: reservation.id },
            opts: {
              delay: delay,
              jobId: `reservation-start-${reservation.id}`, // 중복 적재 방지
              removeOnComplete: true,
              removeOnFail: true,
            },
          };
        })
        .filter((job): job is NonNullable<typeof job> => job !== null);

      // 2. addBulk를 이용해 Redis에 한 번에 일괄 적재 (Network I/O 최적화)
      if (jobs.length > 0) {
        await this.reservationQueue.addBulk(jobs);
        this.logger.log(
          `총 ${jobs.length}개의 예약이 큐에 성공적으로 일괄 등록되었습니다.`,
        );
      }

      if (results.length < limit) {
        hasMore = false;
      } else {
        page++;
      }
    }
  }
}
