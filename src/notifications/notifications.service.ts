import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { JwtUser } from '@/auth/decorater/auth.decorator';
import { CreateNotificationDto } from './dto/create.notification.dto';
import { FindNotificationsDto } from './dto/find.notification.dto';
import { Notification } from './entity/notification.entity';
import { NotificationRecipient } from './entity/notification-recipient.entity';

@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(Notification)
    private readonly notificationsRepository: Repository<Notification>,
    @InjectRepository(NotificationRecipient)
    private readonly notificationRecipientsRepository: Repository<NotificationRecipient>,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * 알림 생성 및 발송
   */
  async create(createNotificationDto: CreateNotificationDto) {
    const { senderId, recipientIds, type, metadata } = createNotificationDto;

    // 트랜잭션
    // 1. 알림 생성
    // 2. Recipient 생성 및 저장
    try {
      const newNotification = await this.dataSource.transaction(
        async (manager) => {
          const notification = manager.create(Notification, {
            type,
            metadata,
            sender: senderId ? { id: senderId } : null,
          });

          const savedNotification = await manager.save(
            Notification,
            notification,
          );

          const recipients = recipientIds.map((id) =>
            manager.create(NotificationRecipient, {
              notification: savedNotification,
              user: { id },
              isRead: false,
            }),
          );

          await manager.save(NotificationRecipient, recipients);

          return savedNotification;
        },
      );

      return newNotification;
    } catch (e) {
      throw new InternalServerErrorException(
        e instanceof Error ? e.message : 'Failed to create notification',
      );
    }
  }

  /**
   * 유저의 알림 목록 조회
   */
  async find(jwtUser: JwtUser, dto: FindNotificationsDto) {
    const { id: userId } = jwtUser;
    const { cursorDate, cursorId, limit } = dto;

    const query = this.notificationRecipientsRepository
      .createQueryBuilder('recipient')
      .leftJoinAndSelect('recipient.notification', 'notification')
      .leftJoinAndSelect('notification.sender', 'sender')
      .select([
        'recipient.id',
        'recipient.isRead',
        'recipient.readAt',
        'recipient.createdAt',
        'notification.id',
        'notification.type',
        'notification.metadata',
        'notification.createdAt',
        'sender.id',
        'sender.nickname',
        'sender.photo',
      ])
      .where('recipient.userId = :userId', { userId });

    if (cursorDate && cursorId) {
      query.andWhere(
        `(DATE_TRUNC('milliseconds', recipient.createdAt) < DATE_TRUNC('milliseconds', CAST(:cursorDate AS timestamptz)) OR (DATE_TRUNC('milliseconds', recipient.createdAt) = DATE_TRUNC('milliseconds', CAST(:cursorDate AS timestamptz)) AND recipient.id < :cursorId))`,
        { cursorDate, cursorId },
      );
    }

    const results = await query
      .orderBy('recipient.createdAt', 'DESC')
      .addOrderBy('recipient.id', 'DESC')
      .take(limit + 1)
      .getMany();

    const hasNext = results.length > limit;
    const slicedResults = hasNext ? results.slice(0, limit) : results;
    const lastRecipient = slicedResults[slicedResults.length - 1];

    return {
      results: slicedResults,
      pagination: {
        limit,
        hasNext,
        nextCursor: {
          id: hasNext ? lastRecipient.id : null,
          createdAt: hasNext ? lastRecipient.createdAt : null,
        },
      },
    };
  }

  // TODO
  /**
   * 알림 읽음 처리
   */
  async updateNotificationRead(jwtUser: JwtUser) {
    const { id: userId } = jwtUser;
    const now = new Date();

    try {
      await this.notificationRecipientsRepository.update(
        {
          user: { id: userId },
          isRead: false,
        },
        {
          isRead: true,
          readAt: now,
        },
      );

      return {
        message: 'Successfully marked all notifications as read',
      };
    } catch (e) {
      throw new InternalServerErrorException(
        e instanceof Error ? e.message : 'Failed to update notification status',
      );
    }
  }

  /**
   * 유저의 안 읽은 알림 EXISTS 조회
   */
  async hasUnreadNotificaiton(jwtUser: JwtUser) {
    const { id: userId } = jwtUser;

    const exists = await this.notificationRecipientsRepository.exists({
      where: {
        user: { id: userId },
        isRead: false,
      },
    });

    return { exists };
  }
}
