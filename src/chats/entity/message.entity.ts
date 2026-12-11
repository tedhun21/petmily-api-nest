import { Column, Entity, ManyToOne } from 'typeorm';
import { CoreEntity } from '@/common/entity/core.entity';
import { User } from '@/users/entity/user.entity';
import { ChatRoom } from './chat-room.entity';

@Entity('messages')
export class Message extends CoreEntity {
  @Column()
  content: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  sender: User;

  @ManyToOne(() => ChatRoom, (chatRoom) => chatRoom.messages, {
    onDelete: 'CASCADE',
  })
  chatRoom: ChatRoom;
}
