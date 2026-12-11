import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '@/token/jwt.guard';
import { AuthUser, JwtUser } from '@/auth/decorater/auth.decorator';
import { PetsService } from './pets.service';
import { CreatePetDto } from './dto/create.pet.dto';
import { UpdatePetDto } from './dto/update.pet.dto';
import { ParseFormDataJsonPipe } from '@/common/pipe/parse-formdata-json.pipe';
import { OffsetPaginationDto } from '@/common/dto/pagination.dto';

@Controller('pets')
export class PetsController {
  constructor(private readonly petsService: PetsService) {}

  @UseGuards(JwtAuthGuard)
  @Post()
  @UseInterceptors(FileInterceptor('file'))
  async create(
    @AuthUser() jwtUser: JwtUser,
    @Body('data', ParseFormDataJsonPipe) dto: CreatePetDto,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.petsService.create(jwtUser, dto, file);
  }

  @UseGuards(JwtAuthGuard)
  @Get()
  find(@AuthUser() jwtUser: JwtUser, @Query() dto: OffsetPaginationDto) {
    return this.petsService.find(jwtUser.id, dto);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.petsService.findOne(id);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id')
  @UseInterceptors(FileInterceptor('file'))
  async update(
    @AuthUser() jwtUser: JwtUser,
    @Param('id', ParseIntPipe) id: number,
    @Body('data', ParseFormDataJsonPipe) dto: UpdatePetDto,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.petsService.update(jwtUser, id, dto, file);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':id')
  delete(@AuthUser() jwtUser: JwtUser, @Param('id', ParseIntPipe) id: number) {
    return this.petsService.delete(jwtUser, id);
  }
}
