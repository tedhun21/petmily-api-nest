import {
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as sgMail from '@sendgrid/mail';

import { SendEmailInput } from './dto/send-email.mail.dto';
import { UsersService } from '@/users/users.service';
import { Verification } from '@/users/entity/verification.entity';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  constructor(
    private readonly usersService: UsersService,
    @InjectRepository(Verification)
    private readonly verificationRepository: Repository<Verification>,
  ) {}

  // 이메일 보내는 함수
  async sendVerificationEmail(email: string, code: string) {
    sgMail.setApiKey(process.env.SENDGRID_API_KEY);

    const msg = {
      to: email,
      from: process.env.SENDGRID_FROM_EMAIL,
      subject: 'Petmily Verificaiton Code',
      text: 'Please type this code in Petmily',
      html: `<strong>${code}</strong>`,
    };

    try {
      await sgMail.send(msg);
      this.logger.log(`📧 Verification email sent to: ${email}`);
    } catch (e) {
      throw e;
    }
  }

  async generateAndSaveVerificationCode(email: string) {
    // TODO
    // const user = await this.usersService.findUserByEmail(email);
    // if (!user) {
    //   throw new NotFoundException('No user found');
    // }
    // let verification = await this.verificationRepository.findOne({
    //   where: { user: { id: user.id } },
    // });
    // if (!verification) {
    //   verification = this.verificationRepository.create({ user });
    // }
    // try {
    //   await this.verificationRepository.save(verification);
    // } catch (e) {
    //   if (e instanceof Error) {
    //     this.logger.error('Error in generateAndSaveVerificationCode', e.stack);
    //   } else {
    //     this.logger.error(
    //       'Error in generateAndSaveVerificationCode',
    //       String(e),
    //     );
    //   }
    //   throw new InternalServerErrorException(
    //     'Failed to save verification code',
    //   );
    // }
  }

  async sendEmailWithCode(sendEmailInput: SendEmailInput) {
    const { email } = sendEmailInput;

    const code = Math.floor(100000 + Math.random() * 900000).toString();

    try {
      // code 이메일 보내기
      await this.sendVerificationEmail(email, code);

      // code 저장
      await this.generateAndSaveVerificationCode(email);

      return { message: 'Sucessfully send mail with code' };
    } catch (e) {
      if (e instanceof Error) {
        this.logger.error('Error in sendEmailWithCode', e.stack);
      } else {
        this.logger.error('Error in sendEmailWithCode', String(e));
      }
      throw new InternalServerErrorException('Fail to send email with code');
    }
  }
}
