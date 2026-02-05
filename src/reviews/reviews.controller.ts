import { Controller, UploadedFiles, UseInterceptors } from '@nestjs/common';

import {
  Body,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from 'src/auth/auth.jwt-guard';
import { AuthUser, JwtUser } from 'src/auth/decorater/auth.decorator';
import { ReviewsService } from './reviews.service';
import { ParamDto } from 'src/common/dto/param.dto';
import { FindReviewsDto } from './dto/find.review.dto';
import { FilesInterceptor } from '@nestjs/platform-express';
import { CreateReviewDto } from './dto/create.review.dto';
import { UpdateReviewDto } from './dto/update.review.dto';
import { ParseFormDataJsonPipe } from 'src/common/pipe/parse-formdata-json.pipe';

@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(FilesInterceptor('files'))
  async create(
    @AuthUser() jwtUser: JwtUser,
    @Body('data', new ParseFormDataJsonPipe(CreateReviewDto)) createReviewDto,
    @UploadedFiles() files: Array<Express.Multer.File>,
  ) {
    return this.reviewsService.create(jwtUser, createReviewDto, files);
  }

  @Get()
  find(@Query() findReviewsDto: FindReviewsDto) {
    return this.reviewsService.find(findReviewsDto);
  }

  @Get(':id')
  findOne(@Param() params: ParamDto) {
    return this.reviewsService.findOne(params);
  }

  @UseGuards(JwtAuthGuard)
  @UseInterceptors(FilesInterceptor('files'))
  @Put(':id')
  async update(
    @AuthUser() jwtUser: JwtUser,
    @Param() params: ParamDto,
    @Body('data', new ParseFormDataJsonPipe(UpdateReviewDto)) updateReviewDto,
    @UploadedFiles() files: Array<Express.Multer.File>,
  ) {
    return this.reviewsService.update(jwtUser, params, updateReviewDto, files);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':id')
  delete(@AuthUser() jwtUser: JwtUser, @Param() params: ParamDto) {
    return this.reviewsService.delete(jwtUser, params);
  }

  @Get('petsitter/:nickname')
  findByPetsitter(@Param() params, @Query() query) {
    return this.reviewsService.findByPetsitter(params, query);
  }
}
