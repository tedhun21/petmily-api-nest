import { Column, Entity, JoinColumn, ManyToMany, ManyToOne } from 'typeorm';

import { CoreEntity } from '@/common/entity/core.entity';
import { Reservation } from '@/reservations/entity/reservation.entity';
import { Client } from '@/users/entity/client.entity';
import { PetGender, PetSpecies } from '../pets.constants';

export { PetGender, PetSpecies } from '../pets.constants';

@Entity('pets')
export class Pet extends CoreEntity {
  @Column()
  name: string;

  @Column({ type: 'enum', enum: PetGender })
  gender: PetGender;

  @Column({ type: 'enum', enum: PetSpecies })
  species: PetSpecies;

  @Column()
  breed: string;

  @Column()
  age: number;

  @Column()
  weight: number;

  @Column()
  neutering: boolean;

  @Column({ nullable: true })
  body?: string;

  @Column({ nullable: true })
  photo?: string;

  @ManyToOne(() => Client, (client) => client.pets)
  @JoinColumn({ name: 'ownerId' })
  owner: Client;

  @ManyToMany(() => Reservation, (reservation) => reservation.pets)
  reservations?: Reservation[];
}
