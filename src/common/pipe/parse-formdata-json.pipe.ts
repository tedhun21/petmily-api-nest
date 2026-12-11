import {
  ArgumentMetadata,
  BadRequestException,
  Injectable,
  PipeTransform,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

@Injectable()
export class ParseFormDataJsonPipe implements PipeTransform {
  constructor() {}

  async transform(value: string, metadata: ArgumentMetadata) {
    let parsed: unknown;

    try {
      parsed = typeof value === 'string' ? JSON.parse(value) : value;
    } catch {
      throw new BadRequestException('Invalid JSON string in multipart data');
    }

    const DtoClass = metadata.metatype;

    if (!DtoClass) {
      return parsed;
    }

    const dto = plainToInstance(DtoClass, parsed);
    const errors = await validate(dto);

    if (errors.length > 0) {
      throw new BadRequestException(errors);
    }

    return dto;
  }
}
