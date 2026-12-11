import { Entity, OneToMany, OneToOne } from 'typeorm';
import { CoreEntity } from '@/common/entity/core.entity';
import { Reservation } from '@/reservations/entity/reservation.entity';
import { JournalActivity } from './journal-activity.entity';

@Entity('journals')
export class Journal extends CoreEntity {
  @OneToOne(() => Reservation, (reservation) => reservation.journal, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  reservation: Reservation;

  @OneToMany(() => JournalActivity, (activity) => activity.journal, {
    cascade: true,
  })
  activities: JournalActivity[];
}
