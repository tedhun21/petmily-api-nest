import { IsNumber } from 'class-validator';

export class ReadMessageDto {
  @IsNumber()
  lastReadMessageId: number;
}
