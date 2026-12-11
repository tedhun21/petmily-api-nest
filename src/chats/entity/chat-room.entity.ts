import { Entity, ManyToOne, OneToMany } from 'typeorm';
import { CoreEntity } from '@/common/entity/core.entity';
import { ChatMember } from './chat-member.entity';
import { Message } from './message.entity';

@Entity('chat_rooms')
export class ChatRoom extends CoreEntity {
  @OneToMany(() => ChatMember, (chatMember) => chatMember.chatRoom)
  chatMembers: ChatMember[];

  @OneToMany(() => Message, (message) => message.chatRoom, {
    onDelete: 'CASCADE',
  })
  messages: Message[];

  @ManyToOne(() => Message, { nullable: true, onDelete: 'SET NULL' })
  lastMessage?: Message;
}
