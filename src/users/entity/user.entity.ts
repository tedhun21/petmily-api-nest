import { CoreEntity } from 'src/common/entity/core.entity';
import { Column, Entity, ManyToMany, OneToMany } from 'typeorm';
import { Pet, PetSpecies } from 'src/pets/entity/pet.entity';
import { ChatMember } from 'src/chats/entity/chatMember.entity';
import { Notification } from 'src/notifications/entity/notification.entity';
import { NotificationRead } from 'src/notifications/entity/notification_read.entity';
import { Paw } from './paw.entity';
import { Exclude, Expose } from 'class-transformer';

export enum UserRole {
  COMMON = 'common',
  CLIENT = 'client',
  PETSITTER = 'petsitter',
}
export enum Provider {
  LOCAL = 'local',
  KAKAO = 'kakao',
  GOOGLE = 'google',
  NAVER = 'naver',
}
export enum DayOfWeek {
  MON = 'mon',
  TUE = 'tue',
  WED = 'wed',
  THU = 'thu',
  FRI = 'fri',
  SAT = 'sat',
  SUN = 'sun',
}

@Entity()
@Exclude() // 모든 필드 노출 X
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

  @Expose({ groups: ['private', 'public'] })
  @Column({ type: 'enum', enum: UserRole, default: UserRole.COMMON })
  role: UserRole;

  @Expose({ groups: ['private'] })
  @Column({ default: false })
  verified: boolean;

  @Expose({ groups: ['private'] })
  @Column({ nullable: true })
  zipcode: string;

  @Expose({ groups: ['private'] })
  @Column({ nullable: true })
  address?: string;

  @Expose({ groups: ['private'] })
  @Column({ nullable: true })
  detailAddress?: string;

  @Expose({ groups: ['private'] })
  @Column({ nullable: true })
  phone?: string;

  @Expose({ groups: ['private', 'public'] })
  @Column({ nullable: true })
  photo?: string;

  @Expose({ groups: ['private', 'public'] })
  @Column({ nullable: true })
  body?: string;

  @Expose({ groups: ['public'] })
  @Column({ default: 0, nullable: true })
  totalStarSum?: number;

  @Expose({ groups: ['public'] })
  @Column({ default: 0, nullable: true })
  reviewCount?: number;

  @Expose({ groups: ['public'] })
  @Column({ default: 0, nullable: true })
  completedReservationsCount?: number;

  @Column({ type: 'enum', enum: Provider })
  provider?: Provider;

  @Expose({ groups: ['private', 'public'] })
  @Column('enum', { array: true, enum: PetSpecies, nullable: true })
  possiblePetSpecies?: PetSpecies[];

  @Expose({ groups: ['private', 'public'] })
  @Column('enum', { array: true, enum: DayOfWeek, nullable: true })
  possibleDays: DayOfWeek[];

  @Expose({ groups: ['private', 'public'] })
  @Column('text', { array: true, nullable: true })
  possibleLocations: string[];

  @Expose({ groups: ['private', 'public'] })
  @Column({ type: 'time', nullable: true })
  possibleStartTime: string;

  @Expose({ groups: ['private', 'public'] })
  @Column({ type: 'time', nullable: true })
  possibleEndTime: string;

  @Expose({ groups: ['private'] })
  @OneToMany(() => Pet, (pet) => pet.owner)
  pets: Pet[];

  @OneToMany(() => Paw, (paw) => paw.client)
  pawsAsClient: Paw[];

  @OneToMany(() => Paw, (paw) => paw.petsitter)
  pawsAsPetsitter: Paw[];

  @Expose({ groups: ['private'] })
  @OneToMany(() => ChatMember, (chatMember) => chatMember.user)
  chatMembers: ChatMember[];

  @Expose({ groups: ['private'] })
  @ManyToMany(() => Notification, (notification) => notification.receivers)
  receivedNotifications: Notification[];

  @Expose({ groups: ['private'] })
  @OneToMany(
    () => NotificationRead,
    (notificationRead) => notificationRead.user,
  )
  notificationReads: NotificationRead[];
}
