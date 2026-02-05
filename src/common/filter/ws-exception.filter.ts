import { ArgumentsHost, Catch, UnauthorizedException } from '@nestjs/common';
import { BaseWsExceptionFilter } from '@nestjs/websockets';
import { Socket } from 'socket.io';

@Catch(UnauthorizedException)
export class WsExceptionFilter extends BaseWsExceptionFilter {
  catch(exception: UnauthorizedException, host: ArgumentsHost) {
    const client: Socket = host.switchToWs().getClient();
    const data = host.getArgByIndex(1) || {}; // Handle cases where data might be undefined
    const callback = host.getArgByIndex(2);
    const { tempId } = data;

    const errorResponse = {
      success: false,
      error: {
        code: 'TOKEN_EXPIRED',
        message: 'Authentication token has expired or is invalid.',
      },
      tempId,
    };

    // ack 콜백 함수가 있다면 ack로 응답
    if (typeof callback === 'function') {
      callback(errorResponse);
    } else {
      // ack 콜백 함수가 없다면 'auth:expired' 이벤트 emit
      client.emit('auth:expired', errorResponse);
    }
  }
}
