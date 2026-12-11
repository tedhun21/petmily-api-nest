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
import { AuthUser, JwtUser } from '@/auth/decorater/auth.decorator';
import { JwtAuthGuard } from '@/token/jwt.guard';
import { ChatsService } from './chats.service';
import { FindMessagesDto } from './dto/find.messages.dto';
import { FindChatRoomsDto } from './dto/find.chatRooms.dto';
import { FindChatRoomByUsersDto } from './dto/find.chatRoomByUsersDto';
import { GetOrCreateChatRoomDto } from './dto/get-or-create.chatRoom.dto';
import { ReadMessageDto } from './dto/read.message.dto';
import { CreateMessageDto } from './dto/create.message.dto';

@Controller('chats')
export class ChatsController {
  constructor(private readonly chatsService: ChatsService) {}

  @Get('get-or-create')
  @UseGuards(JwtAuthGuard)
  getOrCreateRoom(
    @AuthUser() jwtUser: JwtUser,
    @Query() dto: GetOrCreateChatRoomDto,
  ) {
    return this.chatsService.getOrCreateChatRoom(jwtUser, dto);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  findMyRooms(@AuthUser() jwtUser: JwtUser, @Query() dto: FindChatRoomsDto) {
    return this.chatsService.findMyChatRooms(jwtUser, dto);
  }

  @Get('by-members')
  @UseGuards(JwtAuthGuard)
  findChatRoomByUsers(
    @AuthUser() jwtUser: JwtUser,
    @Query() dto: FindChatRoomByUsersDto,
  ) {
    return this.chatsService.findChatRoomByUsers(jwtUser, dto);
  }

  @Get('unread-count')
  @UseGuards(JwtAuthGuard)
  getUnreadMessageCountByUser(@AuthUser() jwtUser: JwtUser) {
    return this.chatsService.getUnreadMessageCountByUser(jwtUser);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  findChatRoom(
    @AuthUser() jwtUser: JwtUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.chatsService.findChatRoom(jwtUser, id);
  }

  @Post('messages')
  @UseGuards(JwtAuthGuard)
  createMessage(@AuthUser() jwtUser: JwtUser, @Body() dto: CreateMessageDto) {
    return this.chatsService.createMessage(jwtUser, dto);
  }

  @Get(':id/messages')
  @UseGuards(JwtAuthGuard)
  findMessages(
    @AuthUser() jwtUser: JwtUser,
    @Param('id', ParseIntPipe) id: number,
    @Query() dto: FindMessagesDto,
  ) {
    return this.chatsService.findMessages(jwtUser, id, dto);
  }

  @Patch(':id/read')
  @UseGuards(JwtAuthGuard)
  markAsRead(
    @AuthUser() jwtUser: JwtUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReadMessageDto,
  ) {
    return this.chatsService.markMessagesAsRead(jwtUser, id, dto);
  }
}
