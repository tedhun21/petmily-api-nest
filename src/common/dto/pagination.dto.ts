import { Type } from 'class-transformer';
import { IsDateString, IsInt, IsOptional } from 'class-validator';

export class OffsetPaginationDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  limit?: number;
}

export class CursorPaginationDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  cursorId?: number;

  @IsOptional()
  @IsDateString()
  cursorDate?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  limit: number;
}
