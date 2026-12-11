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
  UseGuards,
} from '@nestjs/common';
import { AuthUser, JwtUser } from '@/auth/decorater/auth.decorator';
import { JwtAuthGuard } from '@/token/jwt.guard';
import { UsersService } from './users.service';
import { CreatePawDto } from './dto/create.paw.dto';
import { OffsetPaginationDto } from '@/common/dto/pagination.dto';

@Controller('paws')
@UseGuards(JwtAuthGuard)
export class PawsController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  create(@AuthUser() jwtUser: JwtUser, @Body() dto: CreatePawDto) {
    return this.usersService.createPaw(jwtUser, dto);
  }

  @Get('me')
  findMine(@AuthUser() jwtUser: JwtUser, @Query() dto: OffsetPaginationDto) {
    return this.usersService.findMyPaws(jwtUser, dto);
  }

  @Get('status/:userId')
  findStatus(
    @AuthUser() jwtUser: JwtUser,
    @Param('userId', ParseIntPipe) userId: number,
  ) {
    return this.usersService.findPawStatus(jwtUser, userId);
  }

  @Patch(':pawId')
  update(
    @AuthUser() jwtUser: JwtUser,
    @Param('pawId', ParseIntPipe) pawId: number,
  ) {
    return this.usersService.updatePaw(jwtUser, pawId);
  }

  @Delete(':pawId')
  delete(
    @AuthUser() jwtUser: JwtUser,
    @Param('pawId', ParseIntPipe) pawId: number,
  ) {
    return this.usersService.deletePaw(jwtUser, pawId);
  }
}
