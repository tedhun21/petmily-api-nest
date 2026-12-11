import { Type } from 'class-transformer';
import { IsArray, IsNumber, IsOptional, IsString } from 'class-validator';

export class SendMessageDto {
  @IsOptional()
  @IsNumber()
  chatRoomId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsArray()
  @IsNumber({}, { each: true })
  otherUserIds?: number[];

  @IsString()
  tempId: string;

  @IsString()
  content: string;
}
