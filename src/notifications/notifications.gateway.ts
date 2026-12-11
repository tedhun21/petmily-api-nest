import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

import { RedisService } from '@/redis/redis.service';
import { Notification } from './entity/notification.entity';

@WebSocketGateway({ cors: { origin: '*' } })
export class NotificationsGateway {
  private readonly logger = new Logger(NotificationsGateway.name);
  constructor(
    private readonly jwtService: JwtService,
    private readonly redisService: RedisService,
  ) {}

  @WebSocketServer()
  server: Server;

  @SubscribeMessage('noti:user:join')
  async handleJoinNoti(@ConnectedSocket() client: Socket) {
    const { access_token } = client.handshake.auth;

    try {
      const decoded = await this.jwtService.verifyAsync(access_token);
      const { id: userId } = decoded;

      this.logger.log(`🟢 User ${userId} joined room notiUser_${userId}`);

      client.join(`notiUser_${userId}`);
    } catch (e) {
      throw e;
    }
  }

  async sendNotificationsToUsers(
    notification: Notification,
    userIds: number[],
  ) {
    for (const userId of userIds) {
      this.server
        .to(`notiUser_${userId.toString()}`)
        .emit('noti:user:newNoti', notification);
    }
  }
}
