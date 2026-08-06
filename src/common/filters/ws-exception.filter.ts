import { Catch, ArgumentsHost } from '@nestjs/common';
import { BaseWsExceptionFilter, WsException } from '@nestjs/websockets';
import { Socket } from 'socket.io';
import { WsEvents } from '../constants/ws-events';
import { ErrorCode } from '../constants/error-codes';

@Catch()
export class WsExceptionFilter extends BaseWsExceptionFilter {
  catch(exception: any, host: ArgumentsHost) {
    const client = host.switchToWs().getClient<Socket>();

    let code = ErrorCode.INTERNAL_ERROR;
    let message = 'WebSocket processing error';
    let context: any = undefined;

    if (exception instanceof WsException) {
      const error = exception.getError() as any;
      if (typeof error === 'object' && error !== null) {
        code = error.code || ErrorCode.INVALID_PAYLOAD;
        message = error.message || 'Invalid socket request';
        context = error.context;
      } else if (typeof error === 'string') {
        message = error;
      }
    } else if (exception instanceof Error) {
      message = exception.message;
    }

    client.emit(WsEvents.ERROR, {
      code,
      message,
      ...(context !== undefined && { context }),
    });
  }
}
