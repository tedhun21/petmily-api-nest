import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

@Injectable()
export class NullToEmptyJsonInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const response = context.switchToHttp().getResponse();

    return next.handle().pipe(
      map((data) => {
        // null이나 undefined가 들어오면 Express가 본문 비우는 걸 막고 진짜 JSON 'null'을 전송
        if (data === null || data === undefined) {
          response.setHeader('Content-Type', 'application/json');
          return response.send('null');
          // return null;
        }
        return data;
      }),
    );
  }
}
