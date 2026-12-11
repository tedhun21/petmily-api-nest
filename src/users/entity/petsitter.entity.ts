import { CoreEntity } from '@/common/entity/core.entity';
import { Expose } from 'class-transformer';
import { Column, Entity, OneToOne, JoinColumn } from 'typeorm';
import { User } from './user.entity';
import { DayOfWeek } from '../users.constants';
import { PetSpecies } from '@/pets/pets.constants';

@Entity('petsitters')
export class Petsitter extends CoreEntity {
  @OneToOne(() => User, (user) => user.petsitterProfile, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'userId' })
  user: User;

  @Expose({ groups: ['private', 'public'] })
  @Column({
    type: 'enum',
    enum: DayOfWeek,
    array: true,
    default: [],
    nullable: true,
  })
  possibleDays?: DayOfWeek[];

  @Expose({ groups: ['private', 'public'] })
  @Column({ type: 'text', array: true, default: [] })
  possibleLocations: string[];

  @Expose({ groups: ['private', 'public'] })
  @Column({
    type: 'enum',
    enum: PetSpecies,
    array: true,
    default: [],
    nullable: true,
  })
  possiblePetSpecies?: PetSpecies[];

  @Expose({ groups: ['private', 'public'] })
  @Column({ type: 'time', nullable: true })
  possibleStartTime?: string;

  @Expose({ groups: ['private', 'public'] })
  @Column({ type: 'time', nullable: true })
  possibleEndTime?: string;

  // 리뷰 집계 결과이며 petsitters 테이블에 저장하지 않는 조회용 필드
  @Expose({ groups: ['private', 'public'] })
  star?: number | null;

  @Expose({ groups: ['private', 'public'] })
  reviewCount?: number;

  @Expose({ groups: ['private', 'public'] })
  distribution?: { star: number; count: number }[];
}
