import { Type } from 'class-transformer';
import { IsNumber, IsOptional, IsString } from 'class-validator';

export class SearchDto {
  @IsString()
  index: string;

  @IsString()
  query: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  size?: number;
}
