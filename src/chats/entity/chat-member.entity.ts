import { Entity, ManyToOne } from 'typeorm';

import { CoreEntity } from '@/common/entity/core.entity';
import { User } from '@/users/entity/user.entity';
import { ChatRoom } from './chat-room.entity';
import { Message } from './message.entity';

@Entity('chat_members')
export class ChatMember extends CoreEntity {
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  user: User;

  @ManyToOne(() => ChatRoom, (chatRoom) => chatRoom.chatMembers, {
    onDelete: 'CASCADE',
  })
  chatRoom: ChatRoom;

  @ManyToOne(() => Message, { nullable: true })
  lastReadMessage: Message;
}
