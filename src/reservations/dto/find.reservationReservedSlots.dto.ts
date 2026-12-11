import { Type } from 'class-transformer';
import { IsDateString, IsNumber } from 'class-validator';

export class FindReservationsReservedSlotsDto {
  @IsNumber()
  @Type(() => Number)
  petsitterId: number;

  @IsDateString()
  startDate?: string;

  @IsDateString()
  endDate?: string;
}
