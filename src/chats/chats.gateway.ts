import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger, UseGuards } from '@nestjs/common';
import { WsJwtGuard } from '@/common/guard/WsJwtGuard';
import { SendMessageDto } from './dto/send.message.dto';
import { ChatsService } from './chats.service';
import { ReadMessageDto } from './dto/read.message.dto';

@WebSocketGateway({ cors: { origin: '*' } })
export class ChatsGateWay {
  private readonly logger = new Logger(ChatsGateWay.name);

  constructor(private readonly chatsService: ChatsService) {}
  @WebSocketServer()
  server: Server;

  @SubscribeMessage('chat:user:join')
  @UseGuards(WsJwtGuard)
  async handleJoinChatUser(@ConnectedSocket() client: Socket) {
    try {
      const { id: userId } = client.data.user;

      client.join(`chat:user:${userId.toString()}`);
      this.logger.log(`🟢 User ${userId} joined their own room`);
    } catch (e) {
      throw e;
    }
  }

  @SubscribeMessage('chat:room:join')
  @UseGuards(WsJwtGuard)
  async handleJoinChatRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { chatRoomId: number },
  ) {
    const { user } = client.data;
    const { chatRoomId } = payload;

    const roomName = `chat:room:${chatRoomId}`;

    await client.join(roomName);

    try {
      client.join(`chat:room:${chatRoomId}`);
      this.logger.log(`User ${user.id} joined chat:room:${chatRoomId}`);
    } catch (e) {
      throw e;
    }
  }

  @SubscribeMessage('chat:send:message')
  async handleSendMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    payload: SendMessageDto,
  ) {
    const { user } = client.data;
    const { chatRoomId, otherUserIds, tempId, content } = payload;

    try {
      const { savedMessage, memberIds } = await this.chatsService.createMessage(
        user,
        {
          chatRoomId,
          otherUserIds,
          content,
        },
      );

      const roomId = savedMessage.chatRoom.id;
      const roomKey = `chat:room:${roomId}`;

      const roomSockets = await this.server
        .in(`chat:room:${roomKey}`)
        .fetchSockets();
      const joinedUserIds = new Set(
        roomSockets.map((socket) => Number(socket.data.user?.id)),
      );
      const outsideUserIds = memberIds.filter(
        (memberId) => !joinedUserIds.has(memberId),
      );

      this.logger.log(
        `💬 Message saved: ID ${savedMessage.id} in Room ${savedMessage.chatRoom.id}`,
      );

      // 채팅방 안 상대한테만
      client.to(roomKey).emit('chat:room:message:new', savedMessage);

      // 채팅방 밖 상대에게 전달
      for (const memberId of outsideUserIds) {
        this.server.to(`chat:user:${memberId}`).emit('chat:user:message:new', {
          chatRoomId: roomId,
          message: {
            id: savedMessage.id,
            content: savedMessage.content,
            createdAt: savedMessage.createdAt,
          },
        });
      }

      // ack
      return { success: true, data: { message: savedMessage, tempId } };
    } catch {
      return { success: false, data: { tempId } };
    }
  }

  @SubscribeMessage('chat:room:read')
  async handleMarkAsRead(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: ReadMessageDto & { chatRoomId: number },
  ) {
    const { user } = client.data;
    const { chatRoomId, lastReadMessageId } = payload;

    const result = await this.chatsService.markMessagesAsRead(
      user,
      chatRoomId,
      { lastReadMessageId },
    );

    client.to(`chat:room:${chatRoomId}`).emit('chat:room:read:update', result);
  }

  @SubscribeMessage('chat:room:leave')
  @UseGuards(WsJwtGuard)
  handleLeaveChatRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { chatRoomId: number },
  ) {
    const { user } = client.data;
    const { chatRoomId } = data;

    try {
      client.leave(`chat:room:${chatRoomId}`);

      this.logger.log(`👤 User ${user.id} left chat:room:${chatRoomId}`);

      return { success: true, chatRoomId };
    } catch (e) {
      this.logger.error(
        `🔴 Error in chat:room:leave: ${e instanceof Error ? e.message : String(e)}`,
      );
      return {
        success: false,
        message: e instanceof Error ? e.message : String(e),
      };
    }
  }
}
