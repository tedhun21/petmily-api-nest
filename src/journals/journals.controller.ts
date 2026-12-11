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
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { AuthUser, JwtUser } from '@/auth/decorater/auth.decorator';
import { ParseFormDataJsonPipe } from '@/common/pipe/parse-formdata-json.pipe';
import { JwtAuthGuard } from '@/token/jwt.guard';
import { JournalsService } from './journals.service';
import { CreateJournalDto } from './dto/create.journal.dto';
import { UpdateJournalDto } from './dto/update.journal.dto';
import { FindJournalDto } from './dto/find.journal.dto';
import { FindJournalActivityDto } from './dto/find.journal-activity.dto';

@Controller('journals')
export class JournalsController {
  constructor(private readonly journalsService: JournalsService) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(FilesInterceptor('files'))
  create(
    @AuthUser() jwtUser: JwtUser,
    @Body('data', ParseFormDataJsonPipe)
    dto: CreateJournalDto,
    @UploadedFiles()
    files: Array<Express.Multer.File>,
  ) {
    return this.journalsService.create(jwtUser, dto, files);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  find(@AuthUser() jwtUser: JwtUser, @Query() dto: FindJournalDto) {
    return this.journalsService.find(jwtUser, dto);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  findOne(@AuthUser() jwtUser: JwtUser, @Param('id', ParseIntPipe) id: number) {
    return this.journalsService.findOne(jwtUser, id);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(FilesInterceptor('files'))
  async update(
    @AuthUser() jwtUser: JwtUser,
    @Param('id', ParseIntPipe) id: number,
    @Body('data', ParseFormDataJsonPipe)
    dto: UpdateJournalDto,
    @UploadedFiles() files: Array<Express.Multer.File>,
  ) {
    return this.journalsService.update(jwtUser, id, dto, files);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  delete(@AuthUser() jwtUser: JwtUser, @Param('id', ParseIntPipe) id: number) {
    return this.journalsService.delete(jwtUser, id);
  }

  @Get(':id/activities')
  @UseGuards(JwtAuthGuard)
  async findActivities(
    @AuthUser() jwtUser: JwtUser,
    @Param('id', ParseIntPipe) id: number,
    @Query() dto: FindJournalActivityDto,
  ) {
    return this.journalsService.findActivities(jwtUser, id, dto);
  }
}
