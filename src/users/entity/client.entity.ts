import { CoreEntity } from '@/common/entity/core.entity';
import { Pet } from '@/pets/entity/pet.entity';
import { Expose } from 'class-transformer';
import { Entity, OneToMany, OneToOne, JoinColumn } from 'typeorm';
import { User } from './user.entity';

@Entity('clients')
export class Client extends CoreEntity {
  @OneToOne(() => User, (user) => user.clientProfile, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  @Expose({ groups: ['private'] })
  @OneToMany(() => Pet, (pet) => pet.owner)
  pets: Pet[];
}
