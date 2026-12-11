import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { UsersModule } from '@/users/users.module';
import { MailController } from './mail.controller';
import { MailService } from './mail.service';
import { Verification } from '@/users/entity/verification.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Verification]), UsersModule],
  controllers: [MailController],
  providers: [MailService],
  exports: [MailService],
})
export class MailModule {}
