import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RedisModule } from '@/redis/redis.module';
import { ChatsGateWay } from './chats.gateway';
import { ChatsController } from './chats.controller';
import { ChatsService } from './chats.service';
import { ChatRoom } from './entity/chat-room.entity';
import { Message } from './entity/message.entity';
import { ChatMember } from './entity/chat-member.entity';
import { BullModule } from '@nestjs/bullmq';
import { ChatsCleanupProcessor } from './chats.processor';

@Module({
  imports: [
    TypeOrmModule.forFeature([ChatRoom, Message, ChatMember]),
    RedisModule,
    BullModule.registerQueue({
      name: 'chat-room-cleanup',
    }),
  ],
  controllers: [ChatsController],
  providers: [ChatsGateWay, ChatsService, ChatsCleanupProcessor],
})
export class ChatsModule {}
