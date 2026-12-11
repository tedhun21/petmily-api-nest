import {
  IsArray,
  IsEnum,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
} from 'class-validator';
import { NotificationType } from '../entity/notification.entity';

export class CreateNotificationDto {
  @IsOptional()
  @IsNumber()
  senderId?: number;

  @IsArray()
  @IsNumber({}, { each: true })
  recipientIds: number[];

  @IsEnum(NotificationType)
  type: NotificationType;

  @IsNumber()
  referenceId: number; // 관련 리소스 ID (ex. 예약 ID, 메시지 ID 등)

  @IsOptional()
  @IsString()
  message?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>; // 프론트에서 알림 메시지 생성에 사용할 정보
}
