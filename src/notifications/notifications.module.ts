import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RedisModule } from '@/redis/redis.module';
import { KafkaModule } from '@/kafka/kafka.module';
import { NotificationsGateway } from './notifications.gateway';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { Notification } from './entity/notification.entity';
import { NotificationRecipient } from './entity/notification-recipient.entity';
import { NotificationsConsumer } from './notification.consumer';

@Module({
  imports: [
    TypeOrmModule.forFeature([Notification, NotificationRecipient]),
    RedisModule,
    KafkaModule,
  ],
  controllers: [NotificationsController, NotificationsConsumer],
  providers: [NotificationsService, NotificationsGateway],
  exports: [NotificationsService],
})
export class NotificationsModule {}
