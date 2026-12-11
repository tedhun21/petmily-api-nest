import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { UsersModule } from '@/users/users.module';
import { RedisModule } from '@/redis/redis.module';
import { JwtStrategy } from '../token/jwt.strategy';
import { GoogleStrategy } from './google.strategy';

@Module({
  imports: [UsersModule, RedisModule],
  providers: [AuthService, JwtStrategy, GoogleStrategy],
  controllers: [AuthController],
  exports: [AuthService],
})
export class AuthModule {}
