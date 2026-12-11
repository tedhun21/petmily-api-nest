import { CoreEntity } from '@/common/entity/core.entity';
import { Column, Entity, JoinTable, ManyToMany, ManyToOne } from 'typeorm';
import { Journal } from './journal.entity';
import { Pet } from '@/pets/entity/pet.entity';

export enum JournalActivityType {
  MEAL = 'MEAL',
  WATER = 'WATER',
  TOILET = 'TOILET',
  WALK = 'WALK',
  PLAY = 'PLAY',
  REST = 'REST',
  GROOMING = 'GROOMING',
  HEALTH = 'HEALTH',
  TRAINING = 'TRAINING',
  NOTE = 'NOTE',
}

@Entity('journal_activities')
export class JournalActivity extends CoreEntity {
  @Column({ type: 'enum', enum: JournalActivityType })
  type: JournalActivityType;

  @Column({ nullable: true })
  value?: string;

  @Column({ type: 'text', nullable: true })
  note?: string;

  @Column('text', { array: true, nullable: true, default: '{}' })
  photos?: string[];

  @Column({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  recordedAt: Date;

  @ManyToOne(() => Journal, (journal) => journal.activities, {
    onDelete: 'CASCADE',
    nullable: false,
  })
  journal: Journal;

  @ManyToMany(() => Pet, { onDelete: 'CASCADE', nullable: true })
  @JoinTable()
  pets: Pet[];
}
