import { Type } from 'class-transformer';
import { IsInt } from 'class-validator';

export class CreatePawDto {
  @Type(() => Number)
  @IsInt()
  receiverId: number;
}
