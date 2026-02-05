import { CoreEntity } from 'src/common/entity/core.entity';
import { Entity, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { User } from './user.entity';

@Entity()
@Unique(['client', 'petsitter'])
export class Paw extends CoreEntity {
  @ManyToOne(() => User, (user) => user.pawsAsClient, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'clientId' })
  client: User;

  @ManyToOne(() => User, (user) => user.pawsAsPetsitter, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'petsitterId' })
  petsitter: User;
}
