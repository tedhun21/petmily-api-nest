import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ArgumentMetadata, Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import * as cookieParser from 'cookie-parser';
import { RedisIoAdapter } from './common/adapter/reids.io-adapter';

class DebugValidationPipe extends ValidationPipe {
  async transform(value: unknown, metadata: ArgumentMetadata) {
    // multipart/form-data의 @Body('data')는 문자열이므로
    // ParseFormDataJsonPipe에서 JSON 파싱 및 DTO 검증을 수행하도록 통과시킨다.
    if (metadata.type === 'body' && typeof value === 'string') {
      Logger.log(
        '[GlobalValidationPipe] multipart data string skipped',
        'GlobalValidationPipe',
      );
      return value;
    }

    return super.transform(value, metadata);
  }
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const configService = app.get(ConfigService);

  app.use(cookieParser());

  // 전역 유효성 검사 파이프 설정
  app.useGlobalPipes(
    new DebugValidationPipe({
      transform: true, // "1" -> 1 등 자동 타입 변환 // DTO의 타입에 맞게 쿼리/바디를 자동 변환해서 일일이 수동 파싱 안해도 된다
    }),
  );

  // app.useGlobalInterceptors(new NullToEmptyJsonInterceptor());

  const ALLOWED_ORIGINS = configService
    .get<string>('ALLOWED_ORIGINS')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.enableCors({
    origin: ALLOWED_ORIGINS,
    credentials: true,
  });

  app.setGlobalPrefix('api');

  // redis socket 공유 설정
  try {
    const redisIoAdapter = new RedisIoAdapter(app);
    await redisIoAdapter.connectToRedis();
    app.useWebSocketAdapter(redisIoAdapter);
    Logger.log('✅ Redis IoAdapter connected', 'Bootstrap');
  } catch (e) {
    const errorMessage = e instanceof Error ? e.message : String(e);
    Logger.error(
      `❌ Redis IoAdapter connection failed: ${errorMessage}`,
      'Bootstrap',
    );
  }

  // Kafka 연결 설정 (Consumer 설정)
  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.KAFKA,
    options: {
      // 접속 정보
      client: {
        brokers: ['localhost:9092'],
      },
      // 수시 정보
      consumer: {
        groupId: 'petmily-consumer',
      },
    },
  });

  // 카프카 Consumer 등록
  try {
    await app.startAllMicroservices();
    Logger.log('✅ Kafka Consumer connected', 'Bootstrap');
  } catch (e) {
    const errorMessage = e instanceof Error ? e.message : String(e);
    Logger.error(
      `❌ Kafka Consumer connection failed: ${errorMessage}`,
      'Bootstrap',
    );
  }

  // HTTP API 서버는 항상 실행
  await app.listen(8080);
  Logger.log('🚀 HTTP API Server running on port 8080', 'Bootstrap');
}
bootstrap();
