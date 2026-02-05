import {
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
} from 'class-validator';
import { PetGender, PetSpecies } from '../entity/pet.entity';
import { Type } from 'class-transformer';

export class CreatePetDto {
  @IsString()
  name: string;

  @IsEnum(PetSpecies)
  species: PetSpecies;

  @IsEnum(PetGender)
  gender: PetGender;

  @IsString()
  breed: string;

  @Type(() => Number)
  @IsNumber()
  age: number;

  @Type(() => Number)
  @IsNumber()
  weight: number;

  @IsBoolean()
  neutering: boolean;

  @IsOptional()
  @IsString()
  body?: string;
}
