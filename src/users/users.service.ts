import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';

import { Brackets, EntityManager, In, QueryRunner, Repository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import { User, UserRole } from './entity/user.entity';
import { CreateUserDto } from './dto/create.user.dto';
import { JwtUser } from 'src/auth/decorater/auth.decorator';
import { UpdateUserDto } from './dto/update.user.dto';
import { PaginationDto } from 'src/common/dto/pagination.dto';
import { FindPossiblePetsittersDto } from './dto/find.petsitterPossible.dto';
import { ReservationsService } from 'src/reservations/reservations.service';
import { ParamDto } from 'src/common/dto/param.dto';
import { UploadsService } from 'src/uploads/uploads.service';
import { UpdatePawDto } from './dto/updatePaw.user';
import { isValidLocation } from 'src/common/location/location.utils';
import { RedisLocationService } from 'src/redis/location/redis-location.service';
import { RedisService } from 'src/redis/redis.service';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { instanceToPlain, plainToInstance } from 'class-transformer';

import { Paw } from './entity/paw.entity';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    @InjectRepository(Paw)
    private readonly pawsRepository: Repository<Paw>,
    private readonly reservationsService: ReservationsService,
    private readonly uploadsService: UploadsService,
    private readonly jwtService: JwtService,
    private readonly redisService: RedisService,
    private readonly redisLocationService: RedisLocationService,
    private readonly configService: ConfigService,
  ) {}

  async create(createUserDto: CreateUserDto) {
    const { email, nickname, password } = createUserDto;

    const existingUser = await this.usersRepository.findOne({
      where: [{ email }, { nickname }],
    });

    if (existingUser) {
      if (existingUser.email === email) {
        throw new ConflictException({
          statusCode: 409,
          field: 'email',
          message: 'This email is already registered',
          error: 'email_conflict',
        });
      }
      if (existingUser.nickname === nickname) {
        throw new ConflictException({
          statusCode: 409,
          field: 'nickname',
          message: 'This nickname is already registered',
          error: 'nickname_conflict',
        });
      }
    }

    const user = this.usersRepository.create(createUserDto);

    if (password) {
      user.password = await bcrypt.hash(password, 10);
    }

    try {
      const newUser = await this.usersRepository.save(user);

      return {
        id: newUser.id,
        message: 'Successfully create a user',
      };
    } catch (e) {
      throw new InternalServerErrorException(
        'Failed to create a user. Please try again later',
      );
    }
  }

  async getById() {}

  async getByIds(ids: number[]) {
    const users = await this.usersRepository.find({
      where: { id: In(ids) },
      select: ['id', 'nickname', 'photo', 'role'],
    });

    return users;
  }

  // async findByNickname(findByNickname: FindUserByNicknameDto) {
  //   const { nickname } = findByNickname;

  //   const user = await this.usersRepository.findOne({
  //     where: { nickname },
  //   });

  //   if (!user) {
  //     throw new NotFoundException('No user found');
  //   }

  //   return instanceToPlain(user, {
  //     groups: ['public'],
  //   });
  // }

  async me(jwtUser: JwtUser) {
    const { id: userId } = jwtUser;

    const me = await this.usersRepository.findOne({
      where: { id: userId },
    });

    if (!me) {
      throw new NotFoundException('No user found');
    }

    return instanceToPlain(me, {
      groups: [me.role.toLowerCase(), 'private'],
    });
  }

  async getOne(param: ParamDto) {
    const { id: userId } = param;

    const user = await this.usersRepository.findOne({ where: { id: userId } });

    return plainToInstance(User, user, { groups: ['public'] });
  }

  async update(
    params: ParamDto,
    jwtUser: JwtUser,
    updateUserDto: UpdateUserDto,
    file: Express.Multer.File,
  ) {
    const { id } = params;
    const { id: userId, role: currentRole } = jwtUser;
    const { password, role, deletePhoto, ...updataData } = updateUserDto;

    if (userId !== +id) {
      throw new ForbiddenException(
        'You do not have permission to update this user',
      );
    }

    const user = await this.usersRepository.findOne({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('No user found');
    }

    // 사진 로직
    let photo: string | null | undefined;
    // undefined -> "아무것도 안 들어옴" (기존 URL 유지)
    // null -> "삭제만 요청" (DB에 null 저장)
    // string -> "새 URL" (새 이미지 URL 저장)

    // file만 있을 때
    if (file) {
      photo = await this.uploadsService.uploadFile(file);

      // 기존의 사진이 있다면 삭제
      if (user.photo) {
        await this.uploadsService.deleteFile({ url: user.photo });
      }
    }
    // 삭제할 사진만 있을 때 (deletePhoto만 있을 때)
    else if (deletePhoto) {
      await this.uploadsService.deleteFile({ url: deletePhoto });

      photo = null;
    }
    // 3. 아무것도 안 들어올 경우
    // => 기존의 photoUrl을 그대로 사용

    // role을 업데이트 했을때 jwt업데이트
    let newJwt = null;
    if (role && role !== currentRole) {
      const payload = { id: user.id, role };
      newJwt = await this.jwtService.signAsync(payload, {
        secret: this.configService.get<string>('JWT_ACCESS_TOKEN'),
      });
    }

    if (password) {
      user.password = await bcrypt.hash(password, 10);
    }

    const updateUserData = {
      ...user,
      ...updataData,
      role,
      // photo가 undefined가 아닐 때만 필드에 포함
      ...(photo !== undefined && { photo }),
    };

    const updatedUser = await this.usersRepository.save(updateUserData);

    return {
      id: updatedUser.id,
      message: 'Successfully update the user',
      ...(newJwt && { newToken: newJwt }),
    };
  }

  async delete(params: ParamDto, jwtUser: JwtUser) {
    const { id } = params;
    const { id: userId } = jwtUser;

    if (+id !== userId) {
      throw new ForbiddenException(
        'You do not have permission to delete this user',
      );
    }

    const user = await this.usersRepository.findOneBy({ id: userId });

    if (!user) {
      throw new NotFoundException('No user found');
    }

    try {
      await this.usersRepository.remove(user);

      return { id: +userId, message: 'Successfully delete the user' };
    } catch (e) {
      throw new InternalServerErrorException('Fail to delete the user');
    }
  }

  async getPaws(jwtUser: JwtUser, paginationDto: PaginationDto) {
    const { id: userId } = jwtUser;
    const { page, pageSize } = paginationDto;

    const [paws, total] = await this.pawsRepository.findAndCount({
      where: { client: { id: userId } },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });

    const totalPages = Math.ceil(total / pageSize);

    return {
      results: paws,
      pagination: {
        total,
        totalPages,
        page: page,
        pageSize: pageSize,
      },
    };
  }

  async getPaw(jwtUser: JwtUser, opponentId: number) {
    const { id: userId } = jwtUser;

    const paw = await this.pawsRepository.findOne({
      where: { client: { id: userId }, petsitter: { id: opponentId } },
    });

    if (paw) {
      return { success: true, paw };
    }
  }

  async updatePaw(jwtUser: JwtUser, updatePawDto: UpdatePawDto) {
    const { id: userId } = jwtUser;
    const { opponentId, action } = updatePawDto;

    try {
      // 1️⃣ 현재 paw 관계가 있는지 확인
      const paw = await this.pawsRepository.findOne({
        where: {
          client: { id: userId },
          petsitter: { id: opponentId },
        },
      });

      if (action === 'paw') {
        if (!paw) {
          const newPaw = this.pawsRepository.create({
            client: { id: userId },
            petsitter: { id: opponentId },
          });
          await this.pawsRepository.save(newPaw);
        }

        return { success: true, message: 'pawed' };
      } else if (action === 'unpaw') {
        if (paw) {
          await this.pawsRepository.delete(paw.id);
        }
        return { success: true, message: 'unpawed' };
      } else {
        throw new BadRequestException('Invalid action');
      }
    } catch (error) {
      throw new InternalServerErrorException('Failed to update paw');
    }
  }

  async findPossiblePetsitters(
    findPossiblePetsittersDto: FindPossiblePetsittersDto,
  ) {
    const { location, date, startTime, endTime, page, pageSize } =
      findPossiblePetsittersDto;

    // 동적 조건
    const queryBuilder = this.usersRepository
      .createQueryBuilder('user')
      .where('user.role = :role', { role: UserRole.PETSITTER });

    if (location) {
      queryBuilder.andWhere(':location = ANY(user.possibleLocations)', {
        location,
      });

      // Redis 위치 검색 카운트 증가 (안전 처리)
      if (isValidLocation(location)) {
        try {
          if (this.redisService.getClient().status === 'ready') {
            this.redisLocationService.incrementLocationCount(location);
          }
        } catch (error) {
          console.error('❌ Redis 위치 카운트 증가 실패:', error);
        }
      }
    }

    if (date) {
      const targetDate = new Date(date);
      const dayNumberToName = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

      const canonicalDay = dayNumberToName[targetDate.getDay()];

      console.log('canonicalDay for query:', canonicalDay);

      queryBuilder.andWhere(
        'user.possibleDays @> ARRAY[:canonicalDay]::"user_possibledays_enum"[]',
        {
          canonicalDay,
        },
      );
    }

    if (startTime) {
      queryBuilder.andWhere('user.possibleStartTime <= :startTime', {
        startTime,
      });
    }

    if (endTime) {
      queryBuilder.andWhere('user.possibleEndTime >= :endTime', { endTime });
    }

    const [petsitters, total] = await queryBuilder
      .take(pageSize)
      .skip((page - 1) * pageSize)
      .getManyAndCount();

    const totalPages = Math.ceil(total / pageSize);

    return {
      results: plainToInstance(User, petsitters, { groups: ['public'] }),
      pagination: { total, totalPages, page, pageSize },
    };
  }

  // 위치 기반 펫시터 검색
  async findPetsittersByLocation(words: string, paginationDto: PaginationDto) {
    const { page, pageSize } = paginationDto;

    const wordsArray = words.split(' ').map((word) => `%${word}%`); // 검색어를 LIKE 패턴으로 변환

    const query = this.usersRepository
      .createQueryBuilder('user')
      .where('user.role = :role', { role: UserRole.PETSITTER })
      .andWhere(
        new Brackets((qb) => {
          wordsArray.forEach((word) => {
            qb.orWhere('user.possibleLocations ILIKE :word', { word });
          });
        }),
      )
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .select([
        'user.id',
        'user.nickname',
        'user.role',
        'user.photo',
        'user.star',
        'user.reviewCount',
        'user.possibleDays',
        'user.possibleLocations',
        'user.possiblePetSpecies',
        'user.possibleStartTime',
        'user.possibleEndTime',
      ]);

    const [petsitters, total] = await query.getManyAndCount();

    const totalPages = Math.ceil(total / pageSize);

    return {
      results: petsitters,
      pagination: { total, totalPages, page: page, pageSize: pageSize },
    };
  }

  async findStarPetsitters() {}

  async updatePetsitterRating(
    petsitterId: number,
    newStar: number | null,
    oldStar: number | null,
    queryRunner: QueryRunner,
  ) {
    const petsitter = await queryRunner.manager.findOne(User, {
      where: { id: petsitterId },
    });

    if (!petsitter) {
      throw new InternalServerErrorException('Petsitter not found');
    }

    const reviewCount = petsitter.reviewCount;
    const totalStarSum = petsitter.totalStarSum;

    let newReviewCount = reviewCount;
    let newTotalStarSum = totalStarSum;

    // Case 1: create review
    // oldStar는 null이고, newStar만 있을 때
    if (oldStar === null && newStar !== null) {
      newTotalStarSum += newStar;
      newReviewCount += 1;
    }
    // Case 2: update review
    // oldStar와 newStar 모두 있을 때
    else if (oldStar !== null && newStar !== null) {
      // 기존별점 제거 + 새 별점 추가
      newTotalStarSum = newTotalStarSum - oldStar + newStar;
    }

    // Case 3: delete review
    else if (oldStar !== null && newStar === null) {
      newTotalStarSum -= oldStar;
      newReviewCount -= 1;
    }

    petsitter.reviewCount = newReviewCount;
    petsitter.totalStarSum = newTotalStarSum;

    try {
      const updatedPetsitter = await queryRunner.manager.save(petsitter);

      return {
        id: updatedPetsitter.id,
        message: 'Successfully update the petsitter',
      };
    } catch (e) {
      throw new InternalServerErrorException('Fail to update star');
    }
  }

  async updatePetsitterCompleted(petsitterId: number, manager: EntityManager) {
    const petsitter = await manager.findOne(User, {
      where: { id: petsitterId },
    });

    if (!petsitter) {
      throw new NotFoundException('No petsitter found');
    }

    petsitter.completedReservationsCount =
      (petsitter.completedReservationsCount || 0) + 1;

    try {
      await manager.save(petsitter);
    } catch (e) {
      throw new InternalServerErrorException(
        'Fail to update petsitter completed',
      );
    }
  }

  async findUserById(id: number) {
    const user = await this.usersRepository.findOne({
      where: { id },
      select: ['id', 'role'],
    });

    if (!user) {
      throw new NotFoundException('No user found with this ID');
    }

    return user;
  }

  async findUserByEmail(email: string) {
    const user = await this.usersRepository.findOne({
      where: { email },
    });

    if (!user) {
      throw new NotFoundException('No user found with this Email');
    }

    return user;
  }

  async validateUserByEmailAndPassword(email: string, password: string) {
    const user = await this.usersRepository.findOne({
      where: { email },
    });

    if (!user) {
      throw new BadRequestException('Invalid email');
    }

    const isPasswordMatching = await bcrypt.compare(password, user.password);

    if (!isPasswordMatching) {
      throw new BadRequestException('Invalid password');
    }
    return user;
  }
}
