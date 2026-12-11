import { Transform } from 'class-transformer';
import { IsArray, IsNumber } from 'class-validator';

export class FindChatRoomByUsersDto {
  @IsArray()
  @IsNumber({}, { each: true })
  @Transform(({ value }) => {
    if (value === undefined || value === null) return [];
    const arr = Array.isArray(value) ? value : [value];
    return arr.map((v) => Number(v)); // 배열 내부 요소를 확실하게 number로 변환
  })
  otherUserIds: number[];
}
