import { Type } from 'class-transformer';
import {
  IsArray,
  IsInt,
  IsOptional,
  Min,
  ValidateNested,
} from 'class-validator';
import { CreateJournalActivityDto } from './create.journal-activity.dto';

export class CreateJournalDto {
  @IsInt()
  @Min(1)
  @Type(() => Number)
  reservationId!: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateJournalActivityDto)
  activities?: CreateJournalActivityDto[];
}
