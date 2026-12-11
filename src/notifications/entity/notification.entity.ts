import { Column, Entity, JoinColumn, ManyToOne, OneToMany } from 'typeorm';
import { CoreEntity } from '@/common/entity/core.entity';
import { NotificationRecipient } from './notification-recipient.entity';
import { User } from '@/users/entity/user.entity';

export enum NotificationType {
  RESERVATION_PENDING = 'reservation_pending',
  RESERVATION_ACCEPTED = 'reservation_accepted',
  RESERVATION_IN_PROGRESS = 'reservation_in_progress',
  RESERVATION_COMPLETED = 'reservation_completed',
  RESERVATION_CANCELED = 'reservation_canceled',
  CHAT_MESSAGE = 'chat_message',
  SYSTEM_NOTICE = 'system_notice',
}

@Entity('notifications')
export class Notification extends CoreEntity {
  @Column({ type: 'enum', enum: NotificationType })
  type: NotificationType;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'senderId' })
  sender?: User;

  @OneToMany(() => NotificationRecipient, (recipient) => recipient.notification)
  recipients: NotificationRecipient[];

  @Column({ type: 'jsonb', nullable: true })
  metadata?: Record<string, any>;
}
