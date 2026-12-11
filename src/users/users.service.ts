import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { In, Repository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import { instanceToPlain, plainToInstance } from 'class-transformer';
import { JwtUser } from '@/auth/decorater/auth.decorator';
import { User } from './entity/user.entity';
import { DayOfWeek, UserRole } from './users.constants';
import { Paw } from './entity/paw.entity';
import { Client } from './entity/client.entity';
import { Petsitter } from './entity/petsitter.entity';
import { UploadsService } from '@/uploads/uploads.service';
import { RedisService } from '@/redis/redis.service';
import { RedisLocationService } from '@/redis/location/redis-location.service';
import { CreateUserDto } from './dto/create.user.dto';
import { UpdateUserDto } from './dto/update.user.dto';
import { RedisAuthService } from '@/redis/auth/redis-auth.service';
import { TokenService } from '@/token/token.service';
import { FindPossiblePetsittersDto } from './dto/find.petsitterPossible.dto';
import { CreatePawDto } from './dto/create.paw.dto';
import { OffsetPaginationDto } from '@/common/dto/pagination.dto';
import { ReviewsService } from '@/reviews/reviews.service';

@Injectable()
export class UsersService {
  private readonly logger = new Logger();

  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    @InjectRepository(Paw)
    private readonly pawsRepository: Repository<Paw>,
    @InjectRepository(Client)
    private readonly clientsRepository: Repository<Client>,
    @InjectRepository(Petsitter)
    private readonly petsittersRepository: Repository<Petsitter>,
    private readonly uploadsService: UploadsService,
    private readonly redisService: RedisService,
    private readonly redisLocationService: RedisLocationService,
    private readonly redisAuthService: RedisAuthService,
    private readonly tokenService: TokenService,
    private readonly reviewsService: ReviewsService,
  ) {}

  async create(dto: CreateUserDto): Promise<User> {
    const { email, nickname, password, role } = dto;

    // 1. 중복 계정 확인
    await this._checkAccountConflicts(email, nickname);

    // 2. 비밀번호 암호화
    const hashedPassword = password
      ? await bcrypt.hash(password, 10)
      : undefined;

    // 3. 엔티티 생성
    const user = this.usersRepository.create({
      ...dto,
      password: hashedPassword,
    });

    // Role에 따른 프로필 초기화
    if (role === UserRole.CLIENT) {
      user.clientProfile = this.clientsRepository.create();
    } else if (role === UserRole.PETSITTER) {
      user.petsitterProfile = this.petsittersRepository.create();
    }

    return this.usersRepository.save(user);
  }

  async getOne(id: number) {
    const existingUser = await this.usersRepository.findOne({
      where: { id },
      relations: ['petsitterProfile', 'clientProfile'],
    });

    if (!existingUser) throw new NotFoundException('User not found');

    if (existingUser.role === UserRole.PETSITTER) {
      const [summary, distribution] = await Promise.all([
        this.reviewsService.getPetsitterReviewSummary(existingUser.id),
        this.reviewsService.getPetsitterReviewDistribution(existingUser.id),
      ]);
      existingUser.petsitterProfile.star = summary.averageStar;
      existingUser.petsitterProfile.reviewCount = summary.reviewCount;
      existingUser.petsitterProfile.distribution = distribution;
    }

    const user = plainToInstance(User, existingUser, { groups: ['public'] });

    return user;
  }

  async getMany(ids: number[]) {
    const users = await this.usersRepository.find({
      where: { id: In(ids) },
      relations: ['petsitterProfile', 'clientProfile'],
    });

    const petsitters = users.filter((user) => user.role === UserRole.PETSITTER);
    if (petsitters.length > 0) {
      const summaries = await Promise.all(
        petsitters.map(
          async (user) =>
            [
              user.id,
              await this.reviewsService.getPetsitterReviewSummary(user.id),
            ] as const,
        ),
      );
      const summaryByUserId = new Map(summaries);
      for (const user of petsitters) {
        const summary = summaryByUserId.get(user.id);
        user.petsitterProfile.star = summary?.averageStar ?? null;
        user.petsitterProfile.reviewCount = summary?.reviewCount ?? 0;
      }
    }

    const publicUsers = users.map((user) =>
      plainToInstance(User, user, { groups: ['public'] }),
    );

    // 요청한 ID 순서와 동일하게 반환
    const usersById = new Map(publicUsers.map((user) => [user.id, user]));
    return ids
      .map((id) => usersById.get(id))
      .filter((user): user is User => user !== undefined);
  }

  async update(
    jwtUser: JwtUser,
    id: number,
    updateUserDto: UpdateUserDto,
    file: Express.Multer.File,
  ): Promise<{
    user: User;
    tokens?: { access_token: string; refresh_token: string };
  }> {
    const { id: jwtUserId } = jwtUser;
    const incomeId = id;
    const { password, role, deletePhoto, petsitter, ...updateData } =
      updateUserDto;

    // 1. 권한 체크
    if (jwtUserId !== incomeId) {
      throw new ForbiddenException('No permission');
    }

    // 2. 조회
    const user = await this.usersRepository.findOne({
      where: { id: jwtUserId },
      relations: ['petsitterProfile', 'clientProfile'],
    });

    if (!user) {
      throw new NotFoundException('No user found');
    }

    // 3. 사진 로직
    if (file) {
      if (user.photo) await this.uploadsService.deleteFile({ url: user.photo });
      user.photo = await this.uploadsService.uploadFile(file, 'user-profile');
    } else if (deletePhoto) {
      await this.uploadsService.deleteFile({ url: deletePhoto });
      user.photo = null;
    }

    // 4. 비밀 번호 암호화
    if (password) {
      user.password = await bcrypt.hash(password, 10);
    }

    // 데이터 업데이트
    const isRoleChanged = role && user.role !== role;
    this.usersRepository.merge(user, updateData);
    if (role) user.role = role;

    // 프로필 자동 생성 보장
    if (user.role === UserRole.CLIENT && !user.clientProfile) {
      user.clientProfile = this.clientsRepository.create();
    } else if (user.role === UserRole.PETSITTER && !user.petsitterProfile) {
      user.petsitterProfile = this.petsittersRepository.create();
    }

    // 펫시터 상세 정보 업데이트
    if (petsitter) {
      this.petsittersRepository.merge(user.petsitterProfile, petsitter);
    }

    const savedUser = await this.usersRepository.save(user);

    let tokens;
    if (isRoleChanged) {
      tokens = await this.tokenService.issueTokens({
        id: savedUser.id,
        role: savedUser.role,
      });
    }

    return { user: savedUser, tokens };
  }

  async delete(jwtUser: JwtUser, id: number) {
    const { id: jwtUserId } = jwtUser;
    const incomeId = id;

    // 1. 본인 확인
    if (jwtUserId !== incomeId) {
      throw new ForbiddenException('No permission');
    }
    // 2. 유저 존재 확인
    const user = await this.usersRepository.findOne({
      where: { id: jwtUserId },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    // 3. 사진 파일 삭제 (있다면)
    if (user.photo) {
      await this.uploadsService.deleteFile({ url: user.photo });
    }
    // 4. 삭제 수행
    await this.usersRepository.delete(jwtUserId);

    // 5. 리프레시 토큰 삭제 (세션 무효화)
    await this.redisAuthService.deleteRefreshToken(jwtUserId);

    return jwtUserId;
  }

  async getMe(jwtUser: JwtUser) {
    const { id: userId, role } = jwtUser;

    const relations = [];
    if (role === UserRole.CLIENT) {
      relations.push('clientProfile');
    } else if (role === UserRole.PETSITTER) {
      relations.push('petsitterProfile');
    }

    const me = await this.usersRepository.findOne({
      where: { id: userId },
      relations,
    });

    if (!me) {
      throw new NotFoundException('No user found');
    }

    return instanceToPlain(me, {
      groups: ['public', 'private'],
    });
  }

  // TODO: cursor
  async findPossiblePetsitters(
    findPossiblePetsittersDto: FindPossiblePetsittersDto,
  ) {
    const {
      location,
      startDate,
      endDate,
      startTime,
      endTime,
      petSpecies,
      page,
      limit,
    } = findPossiblePetsittersDto;

    const query = this.usersRepository
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.petsitterProfile', 'petsitterProfile')
      .where('user.role = :role', { role: UserRole.PETSITTER });

    // 1. 위치 필터 (정확한 매칭)
    if (location) {
      query.andWhere(':location = ANY(petsitterProfile.possibleLocations)', {
        location,
      });
    }

    // 2. 반려동물 종류 필터 (교집합: 하나라도 겹치면 통과)
    if (Array.isArray(petSpecies) && petSpecies.length > 0) {
      query.andWhere('petsitterProfile.possiblePetSpecies && :petSpecies', {
        petSpecies,
      });
    }

    // 3. 시간 필터 (펫시터 가능 범위 내)
    if (startTime) {
      query.andWhere('petsitterProfile.possibleStartTime <= :startTime', {
        startTime,
      });
    }
    if (endTime) {
      query.andWhere('petsitterProfile.possibleEndTime >= :endTime', {
        endTime,
      });
    }

    // 4. 날짜/요일 필터 (요청한 모든 요일을 포함해야 함)
    if (startDate) {
      const requiredDays = this.getDaysInRange(startDate, endDate || startDate);
      if (requiredDays.length > 0) {
        query.andWhere('petsitterProfile.possibleDays @> :requiredDays', {
          requiredDays,
        });
      }
    }

    // 5. 페이지네이션 및 결과 가져오기
    const [results, total] = await query
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    const petsitters = results.filter((user) => user.petsitterProfile);
    const summaries = await Promise.all(
      petsitters.map(
        async (user) =>
          [
            user.id,
            await this.reviewsService.getPetsitterReviewSummary(user.id),
          ] as const,
      ),
    );
    const summaryByUserId = new Map(summaries);
    for (const user of petsitters) {
      const summary = summaryByUserId.get(user.id);
      user.petsitterProfile.star = summary?.averageStar ?? null;
      user.petsitterProfile.reviewCount = summary?.reviewCount ?? 0;
    }

    return {
      results: instanceToPlain(results, { groups: ['public'] }),
      pagination: {
        total,
        totalPages: Math.ceil(total / limit),
        page,
        limit,
      },
    };
  }

  async createPaw(jwtUser: JwtUser, dto: CreatePawDto) {
    const { id: userId } = jwtUser;
    const { receiverId } = dto;

    if (userId === receiverId) {
      throw new BadRequestException('Cannot send a paw to yourself');
    }

    const receiver = await this.usersRepository.findOne({
      where: { id: receiverId },
    });

    if (!receiver) {
      throw new NotFoundException('User not found');
    }

    const existingPaw = await this.pawsRepository.findOne({
      where: { requester: { id: userId }, receiver: { id: receiverId } },
      relations: ['requester', 'receiver'],
    });

    if (existingPaw) {
      throw new BadRequestException('Already Paw exists');
    }

    const paw = this.pawsRepository.create({
      requester: { id: userId },
      receiver: { id: receiverId },
    });

    const savedPaw = await this.pawsRepository.save(paw);
    return { id: savedPaw.id };
  }

  async findMyPaws(jwtUser: JwtUser, dto: OffsetPaginationDto) {
    const { id: userId } = jwtUser;
    const { page, limit } = dto;

    const [paws, total] = await this.pawsRepository.findAndCount({
      where: {
        requester: { id: userId },
      },
      skip: (page - 1) * limit,
      take: limit,
    });

    return {
      results: paws,
      pagination: {
        total,
        totalPages: Math.ceil(total / limit),
        page,
        limit,
      },
    };
  }

  async findPawStatus(jwtUser: JwtUser, opponentId: number) {
    const { id: userId } = jwtUser;

    const myPaw = await this.pawsRepository.findOne({
      where: [{ requester: { id: userId }, receiver: { id: opponentId } }],
    });

    const opponentPaw = await this.pawsRepository.findOne({
      where: { requester: { id: opponentId }, receiver: { id: userId } },
    });

    return {
      id: myPaw?.id ?? null,
      isPaw: !!myPaw,
      isPawBack: !!opponentPaw,
    };
  }

  async updatePaw(jwtUser: JwtUser, id: number) {
    const { id: userId } = jwtUser;
    const paw = await this.pawsRepository.findOne({
      where: { id },
      relations: ['requester', 'receiver'],
      select: { receiver: { id: true } },
    });

    if (!paw) {
      throw new NotFoundException('Paw not found');
    }

    if (paw.receiver.id !== userId) {
      throw new ForbiddenException('Only the receiver can accept this paw');
    }

    // TODO
    // if (paw.status !== PawStatus.PENDING) {
    //   throw new ConflictException('Paw is not pending');
    // }

    const updatedPaw = await this.pawsRepository.save(paw);

    return {
      id: updatedPaw.id,
    };
  }

  async deletePaw(jwtUser: JwtUser, id: number) {
    const { id: userId } = jwtUser;

    const paw = await this.pawsRepository.findOne({
      where: { id, requester: { id: userId } },
      relations: { requester: true },
      select: { requester: { id: true } },
    });

    if (!paw) {
      throw new NotFoundException('Paw not found');
    }

    const deletedPaw = await this.pawsRepository.remove(paw);

    return { id: deletedPaw.id };
  }

  async getPawCount(userId: number) {
    const pawCount = await await this.pawsRepository.count({
      where: { receiver: { id: userId } },
    });

    return { userId, pawCount };
  }

  /**
   * 시작일과 종료일 사이의 모든 요일을 추출하는 헬퍼 함수
   */
  private getDaysInRange(start: string, end: string): DayOfWeek[] {
    const startDate = new Date(start);
    const endDate = new Date(end);
    const days = new Set<DayOfWeek>();

    const dayMap: Record<number, DayOfWeek> = {
      0: DayOfWeek.SUN,
      1: DayOfWeek.MON,
      2: DayOfWeek.TUE,
      3: DayOfWeek.WED,
      4: DayOfWeek.THU,
      5: DayOfWeek.FRI,
      6: DayOfWeek.SAT,
    };

    const current = new Date(startDate);
    while (current <= endDate) {
      days.add(dayMap[current.getDay()]);
      current.setDate(current.getDate() + 1);
      if (days.size === 7) break;
    }

    return Array.from(days);
  }

  /** @ServiceHelper
   * 이메일 유저 있는지 확인
   */
  async findUserByEmail(email: string) {
    const user = await this.usersRepository.findOne({ where: { email } });

    if (!user) return null;

    return user;
  }

  /** @ServiceHelper
   * 이메일, 비밀번호로 유저 찾기
   */
  async validateCredentials(email: string, password: string) {
    const user = await this.usersRepository.findOne({ where: { email } });

    if (user && (await bcrypt.compare(password, user.password))) {
      return { id: user.id, role: user.role };
    }

    return null;
  }

  /** @InternalHelper
   이메일, 닉네임 중복 확인 
  */
  private async _checkAccountConflicts(email: string, nickname: string) {
    const existingUser = await this.usersRepository.findOne({
      where: [{ email }, { nickname }],
    });

    if (existingUser) {
      if (existingUser.email === email)
        throw new ConflictException('Email already registered');
      if (existingUser.nickname === nickname)
        throw new ConflictException('Nickname already registered');
    }
  }
}
