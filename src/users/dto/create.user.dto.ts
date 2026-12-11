import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsOptional,
  IsPhoneNumber,
  IsString,
  Length,
} from 'class-validator';
import { Provider, UserRole } from '../users.constants';

export class CreateUserDto {
  @IsString()
  @Length(2, 50)
  username: string;

  @IsString()
  nickname: string;

  @IsEmail()
  email: string;

  @IsOptional()
  @IsString()
  @Length(6, 30)
  password?: string;

  @IsBoolean()
  verified: boolean;

  @IsOptional()
  @IsPhoneNumber('KR')
  phone?: string;

  @IsOptional()
  @IsString()
  zipcode?: string;

  @IsOptional()
  @IsString()
  @Length(1, 1000)
  address?: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  detailAddress?: string;

  @IsEnum(UserRole)
  role: UserRole;

  @IsEnum(Provider)
  provider: Provider;
}
