import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '@/token/jwt.guard';
import { AuthUser, JwtUser } from '@/auth/decorater/auth.decorator';
import { CreateReservationDto } from './dto/create.reservation.dto';
import { ReservationsService } from './reservations.service';
import { UpdateReservationDto } from './dto/update.reservation.dto';
import { FindReservationsDto } from './dto/find.reservation.dto';
import { FindReservedSlotsDto } from './dto/find.reserved-slots.dto';
import { FindPreviousPetsittersDto } from './dto/find.previous-petsitters.dto';

@Controller('reservations')
export class ReservationsController {
  constructor(private readonly reservationsService: ReservationsService) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  create(@AuthUser() jwtUser: JwtUser, @Body() dto: CreateReservationDto) {
    return this.reservationsService.create(jwtUser, dto);
  }

  @Get('month')
  @UseGuards(JwtAuthGuard)
  findReservationMonths(@AuthUser() jwtUser: JwtUser) {
    return this.reservationsService.findReservationMonths(jwtUser);
  }

  @Get('previous-petsitters')
  @UseGuards(JwtAuthGuard)
  findPreviousPetsitters(
    @AuthUser() jwtUser: JwtUser,
    @Query() dto: FindPreviousPetsittersDto,
  ) {
    return this.reservationsService.findPreviousPetsitters(jwtUser, dto);
  }

  @Get('reserved-slots')
  @UseGuards(JwtAuthGuard)
  findReservedSlots(
    @AuthUser() jwtUser: JwtUser,
    @Query() dto: FindReservedSlotsDto,
  ) {
    return this.reservationsService.findReservedSlots(jwtUser, dto);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  find(@AuthUser() jwtUser: JwtUser, @Query() dto: FindReservationsDto) {
    return this.reservationsService.find(jwtUser, dto);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  findOne(@AuthUser() jwtUser: JwtUser, @Param('id', ParseIntPipe) id: number) {
    return this.reservationsService.findOne(jwtUser, id);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  update(
    @AuthUser() jwtUser: JwtUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateReservationDto,
  ) {
    return this.reservationsService.update(jwtUser, id, dto);
  }
}
