import { OffsetPaginationDto } from '@/common/dto/pagination.dto';
import { IsDateString, IsOptional } from 'class-validator';

export class FindPreviousPetsittersDto extends OffsetPaginationDto {
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;
}
