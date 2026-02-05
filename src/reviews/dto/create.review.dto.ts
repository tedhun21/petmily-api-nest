import { Type } from 'class-transformer';
import { IsInt, IsString, Max, Min } from 'class-validator';

export class CreateReviewDto {
  @Type(() => Number)
  @IsInt()
  reservationId: number;

  @Type(() => Number)
  @Min(1)
  @Max(5)
  @IsInt()
  star: number;

  @IsString()
  body: string;
}
