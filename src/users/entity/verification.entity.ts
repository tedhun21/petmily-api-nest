import {
  BeforeInsert,
  BeforeUpdate,
  Column,
  Entity,
  JoinColumn,
  OneToOne,
} from 'typeorm';
import { IsString } from 'class-validator';
import { CoreEntity } from '@/common/entity/core.entity';
import { User } from './user.entity';

@Entity()
export class Verification extends CoreEntity {
  @Column()
  @IsString()
  code: string;

  @OneToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  @BeforeInsert()
  @BeforeUpdate()
  createCode(): void {
    this.code = this.generateVerficationCode();
  }

  generateVerficationCode = () => {
    return Math.floor(100000 + Math.random() * 900000).toString();
  };
}
