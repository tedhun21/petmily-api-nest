import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { ReservationStatus } from './entity/reservation.entity';

@WebSocketGateway({ cors: { origin: '*' } })
export class ReservationsGateWay {
  private readonly logger = new Logger(ReservationsGateWay.name);

  constructor() {}

  @WebSocketServer()
  server: Server;

  @SubscribeMessage('joinReservation')
  handleListenStatus(
    @MessageBody() reservationId: string,
    @ConnectedSocket() client: Socket,
  ) {
    client.join(`reservation_${reservationId}`);
    this.logger.log(`Client joined reservation: ${reservationId}`);
  }

  emitStatusToRoom(reservationId: number, status: ReservationStatus) {
    this.server
      .to(`reservation_${reservationId}`)
      .emit('listenStatus', { newStatus: status });
  }
}
