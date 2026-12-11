import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional } from 'class-validator';
import { OffsetPaginationDto } from '@/common/dto/pagination.dto';

export class FindReviewsDto extends OffsetPaginationDto {
  @IsOptional()
  @Transform(({ value }) => value === 'true')
  @IsBoolean()
  photo?: boolean;
}
