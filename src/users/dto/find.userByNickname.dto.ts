import { IsString } from 'class-validator';

export class FindUserByNicknameDto {
  @IsString()
  nickname: string;
}
