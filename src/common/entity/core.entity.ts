import {
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Expose } from 'class-transformer';

@Entity()
export class CoreEntity {
  @Expose({ groups: ['public', 'private'] })
  @PrimaryGeneratedColumn()
  id: number;

  @Expose({ groups: ['public', 'private'] })
  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @Expose({ groups: ['public', 'private'] })
  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
