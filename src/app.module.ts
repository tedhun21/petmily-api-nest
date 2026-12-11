import { Module } from '@nestjs/common';
import { UsersModule } from './users/users.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';

import { User } from './users/entity/user.entity';
import { AuthModule } from './auth/auth.module';
import { PetsModule } from './pets/pets.module';
import { Pet } from './pets/entity/pet.entity';
import { UploadsModule } from './uploads/uploads.module';
import { ReservationsModule } from './reservations/reservations.module';
import { Reservation } from './reservations/entity/reservation.entity';
import { JournalsModule } from './journals/journals.module';
import { Journal } from './journals/entity/journal.entity';
import { ReviewsModule } from './reviews/reviews.module';
import { Review } from './reviews/entity/review.entity';
import { MailModule } from './mail/mail.module';
import { Verification } from './users/entity/verification.entity';
import { ChatsModule } from './chats/chats.module';
import { ChatRoom } from './chats/entity/chat-room.entity';
import { Message } from './chats/entity/message.entity';
import { MapsModule } from './maps/maps.module';
import { SearchModule } from './search/search.module';
import { RedisModule } from './redis/redis.module';
import { ChatMember } from './chats/entity/chat-member.entity';
import { NotificationsModule } from './notifications/notifications.module';
import { Notification } from './notifications/entity/notification.entity';
import { NotificationRecipient } from './notifications/entity/notification-recipient.entity';
import { KafkaModule } from './kafka/kafka.module';
import { Paw } from './users/entity/paw.entity';
import { Client } from './users/entity/client.entity';
import { Petsitter } from './users/entity/petsitter.entity';
import { TokenModule } from './token/token.module';
import { BullModule } from '@nestjs/bullmq';
import { ScheduleModule } from '@nestjs/schedule';
import { JournalActivity } from './journals/entity/journal-activity.entity';
import { getRedisUrl } from './redis/redis.config';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: `.env.${process.env.NODE_ENV}`,
    }),
    TypeOrmModule.forRoot({
      type: 'postgres',
      url: process.env.DATABASE_URL,
      logging: true,
      entities: [
        User,
        Client,
        Petsitter,
        Paw,
        Pet,
        Reservation,
        Journal,
        JournalActivity,
        Review,
        Verification,
        ChatRoom,
        Message,
        ChatMember,
        Notification,
        NotificationRecipient,
      ],
      synchronize: true,
    }),
    UsersModule,
    AuthModule,
    PetsModule,
    UploadsModule,
    ReservationsModule,
    JournalsModule,
    ReviewsModule,
    MailModule,
    ChatsModule,
    MapsModule,
    SearchModule,
    NotificationsModule,
    TokenModule,
    RedisModule,
    KafkaModule,
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        connection: {
          url: getRedisUrl(configService),
        },
      }),
    }),
    ScheduleModule.forRoot(),
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
