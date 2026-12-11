import { IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { JournalActivityChangeDto } from './journal-activity-change.dto';

export class UpdateJournalDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => JournalActivityChangeDto)
  changes: JournalActivityChangeDto[];
}
