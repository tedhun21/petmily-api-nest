import { Processor, WorkerHost } from '@nestjs/bullmq';
import { InjectRepository } from '@nestjs/typeorm';
import { ChatRoom } from './entity/chat-room.entity';
import { Repository } from 'typeorm';
import { Job } from 'bullmq';
import { Logger } from '@nestjs/common';

@Processor('chat-room-cleanup')
export class ChatsCleanupProcessor extends WorkerHost {
  private readonly logger = new Logger(ChatsCleanupProcessor.name);

  constructor(
    @InjectRepository(ChatRoom)
    private readonly chatRoomsRepository: Repository<ChatRoom>,
  ) {
    super();
  }

  async process(job: Job<{ chatRoomId: number }>) {
    const { chatRoomId } = job.data;
    this.logger.log(`[CleanUp Job] Checking chat room #${chatRoomId}...`);

    const room = await this.chatRoomsRepository.findOne({
      where: { id: chatRoomId },
      relations: ['lastMessage'],
    });

    if (room && !room.lastMessage) {
      await this.chatRoomsRepository.delete(chatRoomId);
      this.logger.log(`[CleanUp Job] Deleted empty chat room #${chatRoomId}`);
    } else {
      this.logger.log(
        `[CleanUp Job] Chat room #${chatRoomId} is active or already removed.`,
      );
    }
  }
}
