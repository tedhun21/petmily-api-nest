import { Module } from '@nestjs/common';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { KafkaService } from './kafka.service';

@Module({
  imports: [
    // Producer 설정
    ClientsModule.register([
      {
        name: 'KAFKA_SERVICE',
        transport: Transport.KAFKA,
        options: {
          client: {
            clientId: 'petmily-producer', // 발신자 서명/ID
            brokers: ['localhost:9092'], // 카프카 서버 주소
            connectionTimeout: 3000,
            producer: {
              retry: {
                retries: 3,
              },
            },
          },
        },
      },
    ]),
  ],
  providers: [KafkaService],
  exports: [ClientsModule, KafkaService],
})
export class KafkaModule {}
