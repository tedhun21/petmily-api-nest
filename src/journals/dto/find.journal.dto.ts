import { CursorPaginationDto } from '@/common/dto/pagination.dto';
import { Type } from 'class-transformer';
import { IsNumber, IsOptional } from 'class-validator';

export class FindJournalDto extends CursorPaginationDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  reservationId?: number;
}
