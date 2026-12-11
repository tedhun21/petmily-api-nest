import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '@/token/jwt.guard';
import { AuthUser, JwtUser } from '@/auth/decorater/auth.decorator';

import { NotificationsService } from './notifications.service';
import { CreateNotificationDto } from './dto/create.notification.dto';
import { FindNotificationsDto } from './dto/find.notification.dto';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @UseGuards(JwtAuthGuard)
  @Post()
  create(@Body() dto: CreateNotificationDto) {
    return this.notificationsService.create(dto);
  }

  @UseGuards(JwtAuthGuard)
  @Get()
  find(@AuthUser() jwtUser: JwtUser, @Query() dto: FindNotificationsDto) {
    return this.notificationsService.find(jwtUser, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('read')
  updateNotificationReads(@AuthUser() jwtUser: JwtUser) {
    return this.notificationsService.updateNotificationRead(jwtUser);
  }

  @UseGuards(JwtAuthGuard)
  @Get('unread')
  getUnreadCount(@AuthUser() jwtUser: JwtUser) {
    return this.notificationsService.hasUnreadNotificaiton(jwtUser);
  }
}
