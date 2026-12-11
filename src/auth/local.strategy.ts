import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-local';
import { UsersService } from '@/users/users.service';

@Injectable()
export class LocalStrategy extends PassportStrategy(Strategy) {
  constructor(private usersService: UsersService) {
    super();
  }

  async validate(username: string, password: string): Promise<any> {
    // TODO
    // const user = await this.usersService.validateUserByEmailAndPassword(
    //   username,
    //   password,
    // );
    // if (!user) {
    //   throw new UnauthorizedException();
    // }
    // return user;
  }
}
