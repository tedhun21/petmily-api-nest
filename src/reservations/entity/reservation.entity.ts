import {
  Column,
  Entity,
  JoinColumn,
  JoinTable,
  ManyToMany,
  ManyToOne,
  OneToOne,
} from 'typeorm';
import { CoreEntity } from '@/common/entity/core.entity';
import { Journal } from '@/journals/entity/journal.entity';
import { Pet } from '@/pets/entity/pet.entity';
import { Review } from '@/reviews/entity/review.entity';
import { User } from '@/users/entity/user.entity';

export enum ReservationStatus {
  DRAFT = 'draft',
  PENDING = 'pending',
  ACCEPTED = 'accepted',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELED = 'canceled',
}

@Entity('reservations')
export class Reservation extends CoreEntity {
  @Column({ type: 'date' })
  startDate: string;

  @Column({ type: 'date' })
  endDate: string;

  @Column({ type: 'time' })
  startTime: string;

  @Column({ type: 'time' })
  endTime: string;

  @Column({ nullable: true })
  zipcode: string;

  @Column()
  address: string;

  @Column()
  detailAddress: string;

  @Column({ type: 'enum', enum: ReservationStatus })
  status: ReservationStatus;

  @Column({ type: 'timestamptz', nullable: true })
  acceptedAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  canceledAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  completedAt: Date;

  @Column({ nullable: true })
  body: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'clientUserId' })
  clientUser: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'petsitterUserId' })
  petsitterUser: User;

  @ManyToMany(() => Pet, (pet) => pet.reservations)
  @JoinTable()
  pets: Pet[];

  @OneToOne(() => Journal, (journal) => journal.reservation)
  @JoinColumn({ name: 'journalId' })
  journal: Journal;

  @OneToOne(() => Review, (review) => review.reservation, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  review: Review;
}
