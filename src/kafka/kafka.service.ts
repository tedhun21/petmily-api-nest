import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ClientKafka } from '@nestjs/microservices';

@Injectable()
export class KafkaService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KafkaService.name);
  private producer: ClientKafka | null = null;

  constructor(
    @Inject('KAFKA_SERVICE') private readonly kafkaClient: ClientKafka,
  ) {}

  async onModuleInit() {
    try {
      this.producer = this.kafkaClient;

      await this.producer.connect();
      this.logger.log('✅ Kafka Producer connected');
    } catch (e) {
      const errorMessage = e instanceof Error ? e.message : String(e);
      this.logger.error('❌ Kafka Producer connection failed: ' + errorMessage);
    }
  }

  async onModuleDestroy() {
    try {
      if (this.kafkaClient) {
        await this.kafkaClient.close();
        this.logger.log('🛑 Kafka connection closed');
      }
    } catch (e) {
      throw e;
    }
  }

  getProducer(): ClientKafka | null {
    if (!this.producer) {
      this.logger.warn('⚠️ Kafka producer is not available');
    }
    return this.producer;
  }

  async emit(topic: string, data: any) {
    this.logger.log(`📡 Kafka Emit: ${topic}`);

    const producer = this.getProducer();
    if (!producer) {
      this.logger.error('❌ Kafka Producer is not available');
      return;
    }

    // 메세지 전송 및 에러 핸들링
    try {
      return producer.emit(topic, data);
    } catch (e) {
      const errorMessage = e instanceof Error ? e.message : String(e);
      this.logger.error(`❌ Failed to emit to ${topic}: ${errorMessage}`);
    }
  }
}
