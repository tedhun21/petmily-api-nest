import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseArrayPipe,
  Post,
  Put,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create.user.dto';
import { JwtAuthGuard } from 'src/auth/auth.jwt-guard';
import { AuthUser, JwtUser } from 'src/auth/decorater/auth.decorator';
import { UpdateUserDto } from './dto/update.user.dto';
import { ParamDto } from 'src/common/dto/param.dto';
import { PaginationDto } from 'src/common/dto/pagination.dto';
import { FindPossiblePetsittersDto } from './dto/find.petsitterPossible.dto';
import { FileInterceptor } from '@nestjs/platform-express';
import { UpdatePawDto } from './dto/updatePaw.user';
import { ParseFormDataJsonPipe } from 'src/common/pipe/parse-formdata-json.pipe';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}
  @Post()
  create(@Body() createUserDto: CreateUserDto) {
    return this.usersService.create(createUserDto);
  }

  @Get()
  getByIds(
    @Query('ids', new ParseArrayPipe({ items: Number, separator: ',' }))
    ids: number[],
  ) {
    return this.usersService.getByIds(ids);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@AuthUser() jwtUser: JwtUser) {
    return this.usersService.me(jwtUser);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me/paws')
  getPaws(@AuthUser() jwtUser: JwtUser, @Query() paginationDto: PaginationDto) {
    return this.usersService.getPaws(jwtUser, paginationDto);
  }

  @UseGuards(JwtAuthGuard)
  @Get('paws/:opponentId')
  getPaw(
    @AuthUser() jwtUser: JwtUser,
    @Param('opponentId') opponentId: number,
  ) {
    return this.usersService.getPaw(jwtUser, opponentId);
  }

  @UseGuards(JwtAuthGuard)
  @Put('me/paws')
  updatePaws(@AuthUser() jwtUser: JwtUser, @Body() updatePawDto: UpdatePawDto) {
    return this.usersService.updatePaw(jwtUser, updatePawDto);
  }

  @Get(':id')
  getOne(@Param() param: ParamDto) {
    return this.usersService.getOne(param);
  }

  @UseGuards(JwtAuthGuard)
  @Put(':id')
  @UseInterceptors(FileInterceptor('file'))
  async update(
    @Param() paramDto: ParamDto,
    @AuthUser() jwtUser: JwtUser,
    @Body('data', new ParseFormDataJsonPipe(UpdateUserDto)) updateUserDto,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.usersService.update(paramDto, jwtUser, updateUserDto, file);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':id')
  delete(@Param() params: ParamDto, @AuthUser() jwtUser: JwtUser) {
    return this.usersService.delete(params, jwtUser);
  }

  @Get('petsitters/possible')
  findPossiblePetsitters(
    @Query() findPossiblePetsittersDto: FindPossiblePetsittersDto,
  ) {
    console.log(findPossiblePetsittersDto);
    return this.usersService.findPossiblePetsitters(findPossiblePetsittersDto);
  }

  @Get('petsitters/star')
  findStarPetsitters() {
    console.log('star');
  }

  @Get('petsitters/review')
  findReviewPetsitters() {
    console.log('review');
  }

  @Get('petsitters/new')
  findNewPetsitters() {
    console.log('new');
  }
}
