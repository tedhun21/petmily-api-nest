import { Column, Entity, OneToMany, OneToOne } from 'typeorm';
import { Exclude, Expose } from 'class-transformer';
import { CoreEntity } from '@/common/entity/core.entity';
import { Client } from './client.entity';
import { Petsitter } from './petsitter.entity';
import { UserRole, Provider } from '../users.constants';
import { Paw } from './paw.entity';
import { NotificationRecipient } from '@/notifications/entity/notification-recipient.entity';

@Entity('users')
@Exclude()
export class User extends CoreEntity {
  @Expose({ groups: ['private'] })
  @Column()
  username: string;

  @Expose({ groups: ['private', 'public'] })
  @Column({ nullable: true })
  nickname?: string;

  @Expose({ groups: ['private'] })
  @Column()
  email: string;

  @Column({ nullable: true })
  password?: string;

  @Expose({ groups: ['private'] })
  @Column({ nullable: true })
  phone?: string;

  @Expose({ groups: ['private'] })
  @Column({ nullable: true })
  zipcode?: string;

  @Expose({ groups: ['private'] })
  @Column({ nullable: true })
  address?: string;

  @Expose({ groups: ['private'] })
  @Column({ nullable: true })
  detailAddress?: string;

  @Expose({ groups: ['private', 'public'] })
  @Column({ nullable: true })
  photo?: string;

  @Expose({ groups: ['private', 'public'] })
  @Column({ nullable: true })
  body?: string;

  @Expose({ groups: ['public', 'private'] })
  @Column({ type: 'enum', enum: UserRole, default: UserRole.USER })
  role: UserRole;

  @Expose({ groups: ['private'] })
  @Column({ default: false })
  verified: boolean;

  @Column({ type: 'enum', enum: Provider })
  provider?: Provider;

  @Expose({ groups: ['private', 'public'] })
  @OneToOne(() => Client, (client) => client.user)
  clientProfile?: Client;

  @Expose({ groups: ['private', 'public'] })
  @OneToOne(() => Petsitter, (petsitter) => petsitter.user)
  petsitterProfile?: Petsitter;

  @Expose({ groups: ['private'] })
  @OneToMany(() => NotificationRecipient, (recipient) => recipient.user)
  notificationRecipients: NotificationRecipient[];

  @Expose({ groups: ['private'] })
  @OneToMany(() => Paw, (paw) => paw.requester)
  requestedPaws: Paw[];

  @Expose({ groups: ['private'] })
  @OneToMany(() => Paw, (paw) => paw.receiver)
  receivedPaws: Paw[];
}
