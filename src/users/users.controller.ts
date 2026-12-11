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
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthUser, JwtUser } from '@/auth/decorater/auth.decorator';
import { JwtAuthGuard } from '@/token/jwt.guard';
import { ParseFormDataJsonPipe } from '@/common/pipe/parse-formdata-json.pipe';
import { Response } from 'express';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create.user.dto';
import { UpdateUserDto } from './dto/update.user.dto';
import { FindPossiblePetsittersDto } from './dto/find.petsitterPossible.dto';
import { FindUsersDto } from './dto/find.users.dto';
import { getRefreshCookieOptions } from '@/auth/auth.utils';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  create(@Body() dto: CreateUserDto) {
    return this.usersService.create(dto);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  getMe(@AuthUser() jwtUser: JwtUser) {
    return this.usersService.getMe(jwtUser);
  }

  @Get(':id')
  getOne(@Param('id', ParseIntPipe) id: number) {
    return this.usersService.getOne(id);
  }

  @Get()
  findMany(@Query() dto: FindUsersDto) {
    return this.usersService.getMany(dto.ids);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(FileInterceptor('file'))
  async update(
    @AuthUser() jwtUser: JwtUser,
    @Param('id', ParseIntPipe) id: number,
    @Body('data', ParseFormDataJsonPipe)
    dto: UpdateUserDto,
    @UploadedFile() file: Express.Multer.File,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { user, tokens } = await this.usersService.update(
      jwtUser,
      id,
      dto,
      file,
    );

    if (tokens) {
      res.cookie(
        'refresh_token',
        tokens.refresh_token,
        getRefreshCookieOptions(),
      );

      return {
        id: user.id,
        access_token: tokens.access_token,
      };
    }

    return {
      id: user.id,
    };
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  async delete(
    @AuthUser() jwtUser: JwtUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    const deletedUserId = await this.usersService.delete(jwtUser, id);

    return {
      id: deletedUserId,
    };
  }

  @Get('petsitters/possible')
  findPossiblePetsitters(@Query() dto: FindPossiblePetsittersDto) {
    return this.usersService.findPossiblePetsitters(dto);
  }

  @Get(':userId/paws/count')
  getPawCount(@Param('userId', ParseIntPipe) userId: number) {
    return this.usersService.getPawCount(userId);
  }
}
