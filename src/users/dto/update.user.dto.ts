import { PartialType } from '@nestjs/mapped-types';
import {
  IsOptional,
  ValidateNested,
  IsString,
  IsArray,
  IsEnum,
} from 'class-validator';
import { Type } from 'class-transformer';
import { CreateUserDto } from './create.user.dto';
import { DayOfWeek } from '../users.constants';
import { PetSpecies } from '@/pets/pets.constants';

export class UpdatePetsitterDto {
  @IsOptional()
  @IsEnum(DayOfWeek, { each: true })
  @IsArray()
  possibleDays?: DayOfWeek[];

  @IsOptional()
  @IsString({ each: true })
  @IsArray()
  possibleLocations?: string[];

  @IsOptional()
  @IsEnum(PetSpecies, { each: true })
  @IsArray()
  possiblePetSpecies?: PetSpecies[];

  @IsOptional()
  @IsString()
  possibleStartTime?: string;

  @IsOptional()
  @IsString()
  possibleEndTime?: string;
}

export class UpdateUserDto extends PartialType(CreateUserDto) {
  @IsOptional()
  @IsString()
  deletePhoto?: string;

  @IsOptional()
  @Type(() => UpdatePetsitterDto)
  @ValidateNested()
  petsitter?: UpdatePetsitterDto;
}
