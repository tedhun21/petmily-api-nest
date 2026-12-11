import { Column, Entity, JoinColumn, OneToOne } from 'typeorm';
import { CoreEntity } from '@/common/entity/core.entity';
import { Reservation } from '@/reservations/entity/reservation.entity';

@Entity('reviews')
export class Review extends CoreEntity {
  @Column()
  star: number;

  @Column()
  body: string;

  @Column('text', { array: true, nullable: true })
  photos: string[];

  @OneToOne(() => Reservation, (reservation) => reservation.review, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'reservationId' })
  reservation: Reservation;
}
