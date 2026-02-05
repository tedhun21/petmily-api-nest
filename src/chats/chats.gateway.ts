import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { ChatsService } from './chats.service';
import { SendMessageDto } from './dto/send.message.dto';
import { ReadMessageDto } from './dto/read.message.dto';
import { Logger, UseFilters, UseGuards } from '@nestjs/common';
import { WsJwtGuard } from 'src/common/guard/WsJwtGuard';
import { WsExceptionFilter } from 'src/common/filter/ws-exception.filter';

@WebSocketGateway({ cors: { origin: '*' } })
export class ChatsGateWay {
  private readonly logger = new Logger(ChatsGateWay.name);

  constructor(private readonly chatsService: ChatsService) {}
  @WebSocketServer()
  server: Server;

  @UseGuards(WsJwtGuard)
  @SubscribeMessage('chat:user:join')
  async handleJoinChatUser(@ConnectedSocket() client: Socket) {
    try {
      const { id: userId } = client.data.user;

      client.join(`chatUser_${userId.toString()}`);
      this.logger.log(`🟢 User ${userId} joined their own room`);
    } catch (e) {
      this.logger.error('🔴 Invalid token for chat:user:join:', e);
    }
  }

  @UseGuards(WsJwtGuard)
  @SubscribeMessage('chat:room:join')
  async handleJoinChatRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { chatRoomId: number },
  ) {
    const { user } = client.data;
    const { chatRoomId } = data;

    try {
      client.join(`chatRoom_${chatRoomId}`);
      this.logger.log(`User ${user.id} joined chatRoom_${chatRoomId}`);
    } catch (e) {
      this.logger.error('Invalid token for chat:room:join:', e);
    }
  }

  @UseGuards(WsJwtGuard)
  @UseFilters(WsExceptionFilter)
  @SubscribeMessage('chat:message:new')
  async handleSendMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: SendMessageDto,
  ) {
    const { user } = client.data;
    const { chatRoomId, opponentIds, tempId, content } = data;

    try {
      // 1. 메시지 생성 및 저장
      const newMessage = await this.chatsService.createMessage(user, {
        chatRoomId,
        opponentIds,
        content,
      });

      if (!newMessage || !newMessage.chatRoom) {
        return {
          success: false,
          error: {
            code: 'MESSAGE_CREATION_FAILED',
            message: 'Failed to create and save the message.',
          },
          tempId,
        };
      }

      const newChatRoomId = newMessage.chatRoom.id;

      // 2. 채팅방의 모든 멤버 ID 조회
      const memberIds =
        await this.chatsService._getChatRoomMemberIds(newChatRoomId);

      // 3. 메시지 전파
      // Case A: 새 채팅방이 만들어 졌을 때
      if (!chatRoomId && opponentIds) {
        // 새 채팅방이기 때문에 유저 개인에게 글로벌 전파
        for (const userId of memberIds) {
          this.server
            .to(`chatUser_${userId}`)
            .emit('chat:user:message:new', newMessage);
        }

        return {
          success: true,
          data: newMessage,
          tempId,
        };
      }

      // Case B: 채팅방이 있는 상태에서 새 메시지
      if (chatRoomId) {
        // 채팅방에 전파
        this.server
          .to(`chatRoom_${newChatRoomId}`)
          .emit('chat:room:message:new', { newMessage, tempId });

        // 채팅방에 있는 유저
        const socketsInRoom = await this.server
          .in(`chatRoom_${newChatRoomId}`)
          .fetchSockets();
        const userIdsInRoom = socketsInRoom.map((s) => s.data.user.id);

        // 채팅방에 없는 유저
        const userIdsNotInRoom = memberIds.filter(
          (id) => !userIdsInRoom.includes(id),
        );

        // 채팅방에 없는 유저에게 전파
        for (const userId of userIdsNotInRoom) {
          this.server
            .to(`chatUser_${userId}`)
            .emit('chat:user:message:new', newMessage);
        }

        return {
          success: true,
          data: newMessage,
          tempId,
        };
      }
    } catch (e) {
      this.logger.error(
        `🔴 Failed to handle new message: ${e.message}`,
        e.stack,
      );

      return {
        success: false,
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: e.message,
        },
        tempId,
      };
    }
  }

  @UseGuards(WsJwtGuard)
  @UseFilters(WsExceptionFilter)
  @SubscribeMessage('chat:read:mark')
  async markReadMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: ReadMessageDto,
  ) {
    const { chatRoomId, lastReadMessageId, lastReadMessageCreatedAt } = data;
    const { user } = client.data;

    try {
      await this.chatsService._markMessagesAsRead(user, chatRoomId, {
        lastReadMessageId,
        lastReadMessageCreatedAt,
      });

      const lastReadMessage = {
        id: lastReadMessageId,
        chatRoom: { id: chatRoomId },
        createdAt: lastReadMessageCreatedAt,
      };

      this.server.to(`chatRoom_${chatRoomId}`).emit('chat:room:read:update', {
        lastReadMessage,
        readBy: user.id,
      });

      this.server.to(`chatUser_${user.id}`).emit('chat:user:newMessage:clear', {
        lastReadMessage,
        readBy: user.id,
      });
    } catch (e) {
      this.logger.error(
        `🔴 Failed to mark messages as read: ${e.message}`,
        e.stack,
      );
    }
  }
}
