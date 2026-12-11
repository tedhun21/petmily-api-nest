import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { JournalActivityType } from '../entity/journal-activity.entity';

export class CreateJournalActivityDto {
  @IsArray()
  @IsInt({ each: true })
  @Type(() => Number)
  @IsOptional()
  petIds: number[];

  @IsEnum(JournalActivityType)
  type: JournalActivityType;

  @IsOptional()
  value?: string | number | string[];

  @IsOptional()
  @IsString()
  note?: string;

  @IsOptional()
  recordedAt?: string;

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @Min(0, { each: true })
  photoIndexes?: number[];
}
