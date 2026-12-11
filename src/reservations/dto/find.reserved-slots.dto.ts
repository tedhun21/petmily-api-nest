import { Type } from 'class-transformer';
import { IsDateString, IsNumber } from 'class-validator';

export class FindReservedSlotsDto {
  @Type(() => Number)
  @IsNumber()
  petsitterId: number;

  @IsDateString()
  startDate: string;

  @IsDateString()
  endDate: string;
}
