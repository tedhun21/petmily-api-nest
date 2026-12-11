import { Entity, ManyToOne, Unique } from 'typeorm';
import { CoreEntity } from '@/common/entity/core.entity';
import { User } from './user.entity';

@Entity('paws')
@Unique(['requester', 'receiver'])
export class Paw extends CoreEntity {
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  requester: User;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  receiver: User;
}
