import { PartialType } from '@nestjs/mapped-types';
import { NotificationRecipient } from '../entity/notification-recipient.entity';

export class UpdateNotificationRecipientDto extends PartialType(
  NotificationRecipient,
) {}
