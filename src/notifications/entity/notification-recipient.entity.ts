import { Column, Entity, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { CoreEntity } from '@/common/entity/core.entity';
import { Notification } from './notification.entity';
import { User } from '@/users/entity/user.entity';

@Entity('notification_recipients')
@Unique('UQ_notification_recipient_notification_user', ['notification', 'user'])
export class NotificationRecipient extends CoreEntity {
  @ManyToOne(() => Notification, (notification) => notification.recipients, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'notificationId' })
  notification: Notification;

  @ManyToOne(() => User, (user) => user.notificationRecipients, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'userId' })
  user: User;

  @Column({ type: 'boolean', default: false })
  isRead: boolean;

  @Column({ type: 'timestamptz', nullable: true })
  readAt: Date | null;
}
