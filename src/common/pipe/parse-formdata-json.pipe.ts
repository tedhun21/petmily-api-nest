import {
  BadRequestException,
  Injectable,
  PipeTransform,
  Type,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

@Injectable()
export class ParseFormDataJsonPipe implements PipeTransform {
  constructor(private readonly dto: Type<any>) {}

  async transform(value: any) {
    if (!this.dto) {
      return value;
    }
    let parsed: any;
    try {
      parsed = typeof value === 'string' ? JSON.parse(value) : value;
    } catch (error) {
      throw new BadRequestException('Invalid JSON string in multipart data');
    }

    const instance = plainToInstance(this.dto, parsed);
    const errors = await validate(instance);
    if (errors.length > 0) {
      throw new BadRequestException(errors);
    }

    return instance;
  }
}
