import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PetsController } from './pets.controller';
import { PetsService } from './pets.service';
import { UploadsModule } from '@/uploads/uploads.module';
import { Pet } from './entity/pet.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Pet]), UploadsModule],
  controllers: [PetsController],
  providers: [PetsService],
})
export class PetsModule {}
