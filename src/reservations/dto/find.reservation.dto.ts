import {
  IsArray,
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
} from 'class-validator';
import { ReservationStatus } from '../entity/reservation.entity';
import { OffsetPaginationDto } from '@/common/dto/pagination.dto';
import { Transform, Type } from 'class-transformer';

export class FindReservationsDto extends OffsetPaginationDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  petsitterId?: number;

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;

  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined || value === null || value === '') {
      return undefined;
    }
    return Array.isArray(value) ? value : [value];
  })
  @IsArray()
  @IsEnum(ReservationStatus, { each: true })
  status?: ReservationStatus[];

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  petId?: number;

  @IsOptional()
  @IsString()
  search?: string;
}
