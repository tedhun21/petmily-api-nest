import { Controller, Logger } from '@nestjs/common';
import { EventPattern, Payload } from '@nestjs/microservices';
import { NotificationsService } from './notifications.service';
import { NotificationType } from './entity/notification.entity';
import { ReservationStatus } from '@/reservations/entity/reservation.entity';
import { CreateNotificationDto } from './dto/create.notification.dto';

const RESERVATION_STATUS_NOTIFICATION_MAP: Partial<
  Record<ReservationStatus, NotificationType>
> = {
  [ReservationStatus.PENDING]: NotificationType.RESERVATION_PENDING,
  [ReservationStatus.ACCEPTED]: NotificationType.RESERVATION_ACCEPTED,
  [ReservationStatus.IN_PROGRESS]: NotificationType.RESERVATION_IN_PROGRESS,
  [ReservationStatus.COMPLETED]: NotificationType.RESERVATION_COMPLETED,
  [ReservationStatus.CANCELED]: NotificationType.RESERVATION_CANCELED,
};

@Controller()
export class NotificationsConsumer {
  private readonly logger = new Logger(NotificationsConsumer.name);
  constructor(private readonly notificationsService: NotificationsService) {}

  @EventPattern('reservation.created')
  async handleReservationCreated(
    @Payload()
    paylaod: {
      reservationId: number;
      senderId: number;
      recipientIds: number[];
      status: ReservationStatus;
    },
  ) {
    this.logger.log(`📡 Kafka Received: reservation.created`);
    const { reservationId, senderId, recipientIds, status } = paylaod;

    const notificationType = RESERVATION_STATUS_NOTIFICATION_MAP[status];

    if (!notificationType || !recipientIds?.length) {
      return;
    }

    const dto: CreateNotificationDto = {
      referenceId: reservationId,
      senderId,
      recipientIds,
      type: notificationType,
    };

    await this.notificationsService.create(dto);
  }

  @EventPattern('reservation.updated')
  async handleReservationUpdated(
    @Payload()
    payload: {
      reservationId: number;
      senderId: number;
      recipientIds: number[];
      status: ReservationStatus;
    },
  ) {
    this.logger.log(`📡 Kafka Received: reservation.updated`);
    const { reservationId, senderId, recipientIds, status } = payload;

    const notificationType = RESERVATION_STATUS_NOTIFICATION_MAP[status];

    if (!notificationType || !recipientIds?.length) {
      return;
    }

    const dto: CreateNotificationDto = {
      referenceId: reservationId,
      senderId,
      recipientIds,
      type: notificationType,
      metadata: { reservationId, status: notificationType },
    };
    // Notification 생성
    await this.notificationsService.create(dto);
  }
}
