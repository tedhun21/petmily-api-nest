import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  In,
  LessThanOrEqual,
  MoreThanOrEqual,
  Repository,
} from 'typeorm';
import { Reservation, ReservationStatus } from './entity/reservation.entity';
import { CreateReservationDto } from './dto/create.reservation.dto';
import { UpdateReservationDto } from './dto/update.reservation.dto';
import { JwtUser } from '@/auth/decorater/auth.decorator';
import { FindReservationsDto } from './dto/find.reservation.dto';
import { FindReservedSlotsDto } from './dto/find.reserved-slots.dto';
import { FindPreviousPetsittersDto } from './dto/find.previous-petsitters.dto';
import { UserRole } from '@/users/users.constants';
import { ReservationsGateWay } from './reservations.gateway';
import { KafkaService } from '@/kafka/kafka.service';
import { NotificationType } from '@/notifications/entity/notification.entity';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { JournalActivity } from '@/journals/entity/journal-activity.entity';
import { ReviewsService } from '@/reviews/reviews.service';

@Injectable()
export class ReservationsService {
  private readonly logger = new Logger(ReservationsService.name);

  constructor(
    @InjectRepository(Reservation)
    private readonly reservationsRepository: Repository<Reservation>,
    @InjectRepository(JournalActivity)
    private readonly journalActivitiesRepository: Repository<JournalActivity>,
    private readonly dataSource: DataSource,
    private readonly gateway: ReservationsGateWay,
    private readonly kafkaService: KafkaService,
    @InjectQueue('reservation-cleanup')
    private readonly cleanupQueue: Queue,
    private readonly reviewsService: ReviewsService,
  ) {}

  async create(jwtUser: JwtUser, createReservationDto: CreateReservationDto) {
    const { id: userId } = jwtUser;
    const {
      petsitterId,
      petIds,
      startDate,
      endDate,
      startTime,
      endTime,
      address,
      detailAddress,
      zipcode,
      body,
    } = createReservationDto;

    // 날짜와 시간을 합쳐 시작/종료 시각을 비교한다.
    const start = new Date(`${startDate}T${startTime}:00`);
    const end = new Date(`${endDate}T${endTime}:00`);
    const startAt = `${startDate} ${startTime}:00`;
    const endAt = `${endDate} ${endTime}:00`;

    // 2. 유효성 검증
    if (start >= end) {
      throw new BadRequestException(
        'end date/time must be after start date/time.',
      );
    }

    // 3. 중복 예약 체크
    // 두 시간 범위가 겹치는 조건: 기존 시작 < 새 종료 && 기존 종료 > 새 시작
    const existingReservation = await this.reservationsRepository
      .createQueryBuilder('reservation')
      .where('reservation.petsitterUserId = :petsitterId', { petsitterId })
      .andWhere('reservation.status IN (:...statuses)', {
        statuses: [
          ReservationStatus.DRAFT,
          ReservationStatus.PENDING,
          ReservationStatus.ACCEPTED,
        ],
      })
      .andWhere(
        '(reservation.startDate + reservation.startTime) < :end AND ' +
          '(reservation.endDate + reservation.endTime) > :start',
        { start: startAt, end: endAt },
      )
      .getOne();

    if (existingReservation) {
      throw new ConflictException(
        'The petsitter already has another reservation at this time.',
      );
    }

    // 4. 예약 엔티티 생성 & 저장
    const reservation = this.reservationsRepository.create({
      startDate,
      endDate,
      startTime,
      endTime,
      address,
      detailAddress,
      zipcode,
      body,
      status: ReservationStatus.DRAFT,
      clientUser: { id: userId },
      petsitterUser: { id: petsitterId },
      pets: petIds.map((id) => ({ id })),
    });

    try {
      const newReservation =
        await this.reservationsRepository.save(reservation);

      // 카프카 알림
      await this.kafkaService.emit('reservation.created', {
        reservationId: newReservation.id,
        senderId: userId,
        recipientIds: [petsitterId],
        type: NotificationType.RESERVATION_PENDING,
      });

      // mq 등록
      await this.cleanupQueue.add(
        'check-draft-reservation',
        {
          reservationId: newReservation.id,
        },
        {
          delay: 12 * 60 * 60 * 1000, // 5분
          removeOnComplete: true, // 성공시 자동 제거
          removeOnFail: true, // 실패시 자동 제거
        },
      );

      return { id: newReservation.id };
    } catch (e) {
      if (e instanceof HttpException) throw e;
      throw new InternalServerErrorException(
        e instanceof Error ? e.message : String(e),
      );
    }
  }

  // TODO: cursor pagination
  async find(jwtUser: JwtUser, dto: FindReservationsDto) {
    const { id: userId, role: userRole } = jwtUser;
    const {
      petsitterId,
      startDate,
      endDate,
      status,
      petId,
      page = 1,
      limit = 20,
    } = dto;

    const whereCondition: any = {};

    if (userRole === UserRole.CLIENT) {
      whereCondition.clientUser = { id: userId };
    } else if (userRole === UserRole.PETSITTER) {
      whereCondition.petsitterUser = { id: userId };
    }

    if (petsitterId) {
      whereCondition.petsitterUser = {
        ...whereCondition.petsitterUser,
        id: petsitterId,
      };
    }

    if (petId) {
      whereCondition.pets = { id: petId };
    }

    if (status?.length > 0) {
      whereCondition.status = In(status);
    }

    if (startDate && endDate && startDate > endDate) {
      throw new BadRequestException('startDate must be before endDate');
    }

    // 조회 기간과 예약 기간이 겹치는 예약을 조회한다.
    // 날짜가 하나만 전달된 경우에도 해당 날짜 이후/이전 예약을 포함한다.
    if (startDate) {
      whereCondition.endDate = MoreThanOrEqual(startDate);
    }

    if (endDate) {
      whereCondition.startDate = LessThanOrEqual(endDate);
    }

    const [results, total] = await this.reservationsRepository.findAndCount({
      where: whereCondition,
      relations: ['clientUser', 'petsitterUser', 'pets'],
      select: {
        clientUser: { id: true, nickname: true, photo: true },
        petsitterUser: { id: true, nickname: true, photo: true },
      },
      skip: (page - 1) * limit,
      take: limit,
      order: {
        createdAt: 'DESC',
      },
    });

    return {
      results,
      pagination: {
        total,
        totalPages: Math.ceil(total / limit),
        page,
        limit,
      },
    };
  }

  async findReservedSlots(
    _jwtUser: JwtUser,
    { petsitterId, startDate, endDate }: FindReservedSlotsDto,
  ) {
    if (startDate > endDate) {
      throw new BadRequestException('startDate must be before endDate');
    }

    return this.reservationsRepository.find({
      where: {
        petsitterUser: { id: petsitterId },
        // 조회 기간과 겹치는 예약만 반환한다.
        startDate: LessThanOrEqual(endDate),
        endDate: MoreThanOrEqual(startDate),
        status: In([
          ReservationStatus.DRAFT,
          ReservationStatus.PENDING,
          ReservationStatus.ACCEPTED,
        ]),
      },
      select: {
        id: true,
        startDate: true,
        endDate: true,
        startTime: true,
        endTime: true,
      },
      order: {
        startDate: 'ASC',
        startTime: 'ASC',
      },
    });
  }

  async findOne(jwtUser: JwtUser, id: number) {
    const { id: userId } = jwtUser;
    const reservationId = id;

    const reservation = await this.reservationsRepository.findOne({
      where: { id: reservationId },
      relations: [
        'clientUser',
        'petsitterUser',
        'petsitterUser.petsitterProfile',
        'journal',
        'review',
        'pets',
      ],
      select: {
        clientUser: { id: true, nickname: true, photo: true },
        petsitterUser: {
          id: true,
          nickname: true,
          photo: true,
          petsitterProfile: {
            possibleDays: true,
            possibleStartTime: true,
            possibleEndTime: true,
            possibleLocations: true,
            possiblePetSpecies: true,
          },
        },
        journal: true,
      },
    });

    if (!reservation) {
      throw new NotFoundException('No reservation found');
    }

    if (
      reservation.clientUser.id !== userId &&
      reservation.petsitterUser.id !== userId
    ) {
      throw new ForbiddenException('No permission to fetch a reservation');
    }

    const reviewSummary = await this.reviewsService.getPetsitterReviewSummary(
      reservation.petsitterUser.id,
    );
    reservation.petsitterUser.petsitterProfile.star = reviewSummary.averageStar;
    reservation.petsitterUser.petsitterProfile.reviewCount =
      reviewSummary.reviewCount;

    const latestActivities = await this.journalActivitiesRepository.find({
      where: { journal: { reservation: { id: reservationId } } },
      relations: ['pets'],
      order: { recordedAt: 'DESC' },
      take: 2,
    });

    return {
      ...reservation,
      review: reservation.review ?? null,
      latestActivities: latestActivities.reverse(),
    };
  }

  // 트랜잭션
  // 1. 예약 업데이트
  // 2. Petsitter의 정보 변경
  // 3. 카프카 알림
  async update(
    jwtUser: JwtUser,
    id: number,
    updateReservationDto: UpdateReservationDto,
  ) {
    const { id: userId } = jwtUser;
    const reservationId = id;
    const { status } = updateReservationDto;

    // dataSource.transaction을 통해 자동 커밋/롤백 관리
    const updatedReservation = await this.dataSource.transaction(
      async (manager) => {
        // 1. 트랜잭션 매니저를 통한 예약 조회
        const reservation = await manager.findOne(Reservation, {
          where: { id: reservationId },
          relations: [
            'client',
            'client.client',
            'petsitter',
            'petsitter.petsitter',
          ],
        });

        if (!reservation) throw new NotFoundException('No reservation found');

        if (
          reservation.clientUser.id !== userId &&
          reservation.petsitterUser.id !== userId
        ) {
          throw new ForbiddenException('No permission');
        }

        // 상태 변경 시 시간 기록
        if (status && reservation.status !== status) {
          if (status === ReservationStatus.ACCEPTED)
            reservation.acceptedAt = new Date();
          if (status === ReservationStatus.CANCELED)
            reservation.canceledAt = new Date();
          if (status === ReservationStatus.COMPLETED) {
            reservation.completedAt = new Date();
          }
        }

        // 업데이트할 내용 병합 (merge는 DB 접근 안하므로 기존 repo 사용 가능)
        this.reservationsRepository.merge(reservation, updateReservationDto);

        // 2. 트랜잭션 매니저를 통한 예약 저장
        return await manager.save(Reservation, reservation);
      },
    );

    // 1. 서버 소켓 발행
    this.gateway.emitStatusToRoom(updatedReservation.id, status);

    const recipientIds = [
      updatedReservation.clientUser?.id,
      updatedReservation.petsitterUser?.id,
    ].filter((id) => !!id && id !== userId);

    // 2. 카프카 발행 (알림용)
    await this.kafkaService.emit('reservation.updated', {
      reservationId: updatedReservation.id,
      senderId: userId,
      recipientIds,
      status: updatedReservation.status,
    });

    return {
      id: updatedReservation.id,
      status: updatedReservation.status,
    };
  }

  async findReservationMonths(jwtUser: JwtUser): Promise<string[]> {
    const { id: userId, role } = jwtUser;

    const userRelation =
      role === UserRole.CLIENT
        ? 'clientUser'
        : role === UserRole.PETSITTER
          ? 'petsitterUser'
          : null;

    if (!userRelation) throw new BadRequestException('Invalid role');

    /**
     * [DISTINCT의 작동 원리 (PostgreSQL)]
     * DISTINCT는 (시작월, 종료월)의 '쌍'을 기준으로 중복을 제거합니다.
     *
     * - (3월, 4월)과 (3월, 4월)은 똑같은 쌍이므로 -> 1개로 압축
     * - (3월, 4월)과 (3월, 3월)은 서로 다른 쌍이므로 -> 각각 유지
     */
    const rawResults = await this.reservationsRepository
      .createQueryBuilder('reservation')
      .select(
        "DISTINCT TO_CHAR(reservation.startDate, 'YYYY-MM')",
        'startMonth',
      )
      .addSelect("TO_CHAR(reservation.endDate, 'YYYY-MM')", 'endMonth')
      .innerJoin(`reservation.${userRelation}`, userRelation)
      .where(`${userRelation}.id = :userId`, { userId })
      .getRawMany<{ startMonth: string; endMonth: string }>();

    // Set 최종 중복 정리
    const months = new Set<string>();
    for (const { startMonth, endMonth } of rawResults) {
      months.add(startMonth);
      months.add(endMonth);
    }
    // 최신순 정렬 반환
    return Array.from(months).sort().reverse();
  }

  // TODO: cursor pagination
  async findPreviousPetsitters(
    jwtUser: JwtUser,
    dto: FindPreviousPetsittersDto,
  ) {
    const { id: clientId } = jwtUser;
    const { page, limit, startDate, endDate } = dto;

    const where: any = {
      clientUser: { id: clientId },
      status: ReservationStatus.COMPLETED,
    };

    if (startDate && endDate) {
      where.startDate = LessThanOrEqual(endDate);
      where.endDate = MoreThanOrEqual(startDate);
    } else if (startDate) {
      where.endDate = MoreThanOrEqual(startDate);
    } else if (endDate) {
      where.startDate = LessThanOrEqual(endDate);
    }

    const reservations = await this.reservationsRepository.find({
      where,
      relations: ['petsitterUser'],
      select: { petsitterUser: { id: true, nickname: true } },
      order: {
        startDate: 'DESC',
      },
    });

    const petsitterMap = new Map<number, any>();
    for (const res of reservations) {
      if (res.petsitterUser && !petsitterMap.has(res.petsitterUser.id)) {
        petsitterMap.set(res.petsitterUser.id, res.petsitterUser);
      }
    }

    const allPetsitters = Array.from(petsitterMap.values());
    const paginatedPetsitters = allPetsitters.slice(
      (page - 1) * limit,
      page * limit,
    );

    return {
      results: paginatedPetsitters,
      pagination: {
        total: allPetsitters.length,
        totalPages: Math.ceil(allPetsitters.length / limit),
        page,
        limit,
      },
    };
  }

  /**
   * [System Internal] for cron
   */
  async findForScheduler(query: {
    status: ReservationStatus[];
    page: number;
    limit: number;
  }) {
    const { status, page, limit } = query;

    const [results, total] = await this.reservationsRepository.findAndCount({
      where: {
        status: In(status),
      },
      relations: ['client', 'petsitter', 'pets'],
      skip: (page - 1) * limit,
      take: limit,
      order: {
        createdAt: 'DESC',
      },
    });

    return {
      results,
      pagination: { total, totalPages: Math.ceil(total / limit), page, limit },
    };
  }
}
