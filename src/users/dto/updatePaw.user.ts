import { Type } from 'class-transformer';
import { IsNumber, IsString } from 'class-validator';

export class UpdatePawDto {
  @Type(() => Number)
  @IsNumber()
  opponentId: number;

  @IsString()
  action: 'paw' | 'unpaw';
}
