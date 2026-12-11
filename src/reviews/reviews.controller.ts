import {
  Controller,
  UploadedFiles,
  UseInterceptors,
  Body,
  Delete,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
  Patch,
  ParseIntPipe,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '@/token/jwt.guard';
import { AuthUser, JwtUser } from '@/auth/decorater/auth.decorator';
import { ParseFormDataJsonPipe } from '@/common/pipe/parse-formdata-json.pipe';
import { ReviewsService } from './reviews.service';
import { FindReviewsDto } from './dto/find.review.dto';
import { CreateReviewDto } from './dto/create.review.dto';
import { UpdateReviewDto } from './dto/update.review.dto';
import { OffsetPaginationDto } from '@/common/dto/pagination.dto';

@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @UseGuards(JwtAuthGuard)
  @Post()
  @UseInterceptors(FilesInterceptor('files'))
  create(
    @AuthUser() jwtUser: JwtUser,
    @Body('data', ParseFormDataJsonPipe)
    dto: CreateReviewDto,
    @UploadedFiles() files: Array<Express.Multer.File>,
  ) {
    return this.reviewsService.create(jwtUser, dto, files);
  }

  @Get()
  find(@Query() dto: FindReviewsDto) {
    return this.reviewsService.find(dto);
  }

  @Get('petsitters/:petsitterId')
  findByPetsitter(
    @Param('petsitterId', ParseIntPipe) petsitterId: number,
    @Query() dto: OffsetPaginationDto,
  ) {
    return this.reviewsService.findByPetsitter(petsitterId, dto);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.reviewsService.findOne(id);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id')
  @UseInterceptors(FilesInterceptor('files'))
  async update(
    @AuthUser() jwtUser: JwtUser,
    @Param('id', ParseIntPipe) id: number,
    @Body('data', ParseFormDataJsonPipe)
    dto: UpdateReviewDto,
    @UploadedFiles() files: Array<Express.Multer.File>,
  ) {
    return this.reviewsService.update(jwtUser, id, dto, files);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':id')
  delete(@AuthUser() jwtUser: JwtUser, @Param('id', ParseIntPipe) id: number) {
    return this.reviewsService.delete(jwtUser, id);
  }
}
