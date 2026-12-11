import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { JournalActivityType } from '../entity/journal-activity.entity';

export enum JournalActivityChangeAction {
  CREATE = 'CREATE',
  UPDATE = 'UPDATE',
  DELETE = 'DELETE',
}

export class JournalActivityChangeDataDto {
  @IsOptional()
  @IsEnum(JournalActivityType)
  type?: JournalActivityType;

  @IsOptional()
  value?: string | number | string[];

  @IsOptional()
  @IsString()
  note?: string;

  @IsOptional()
  @IsDateString()
  recordedAt?: string;

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @Type(() => Number)
  petIds?: number[];

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Type(() => Number)
  photoIndexes?: number[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  deletePhotos?: string[];
}

export class JournalActivityChangeDto {
  @IsEnum(JournalActivityChangeAction)
  action: JournalActivityChangeAction;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  id?: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => JournalActivityChangeDataDto)
  activity?: JournalActivityChangeDataDto;
}
