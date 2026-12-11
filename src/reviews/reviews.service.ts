import {
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { JwtUser } from '@/auth/decorater/auth.decorator';
import { UploadsService } from '@/uploads/uploads.service';
import { Review } from './entity/review.entity';
import { CreateReviewDto } from './dto/create.review.dto';
import { UpdateReviewDto } from './dto/update.review.dto';
import { FindReviewsDto } from './dto/find.review.dto';
import { UserRole } from '@/users/users.constants';
import {
  Reservation,
  ReservationStatus,
} from '@/reservations/entity/reservation.entity';
import { OffsetPaginationDto } from '@/common/dto/pagination.dto';
import { RedisReviewService } from '@/redis/review/redis-review.service';

@Injectable()
export class ReviewsService {
  private readonly logger = new Logger(ReviewsService.name);

  constructor(
    @InjectRepository(Review)
    private readonly reviewsRepository: Repository<Review>,
    private readonly uploadsService: UploadsService,
    private readonly dataSource: DataSource,
    private readonly redisReviewService: RedisReviewService,
  ) {}

  async create(
    jwtUser: JwtUser,
    createReviewDto: CreateReviewDto,
    files: Array<Express.Multer.File>,
  ) {
    const { id: userId, role } = jwtUser;
    const { reservationId, star, body } = createReviewDto;

    let photoUrls: string[] = [];

    // 1. 파일이 있으면 업로드
    // 2. 트랜잭션 시작
    // 3. (트랜잭션) 예약 조회
    // 4. (트랜잭션) 리뷰 생성 & 저장
    // 5. 실패시 롤백 & s3 이미시 삭제 요청
    try {
      const uploadResults = await Promise.allSettled(
        (files ?? []).map((file) =>
          this.uploadsService.uploadFile(file, 'reviews'),
        ),
      );

      photoUrls = uploadResults
        .filter(
          (result): result is PromiseFulfilledResult<string> =>
            result.status === 'fulfilled',
        )
        .map((result) => result.value);

      const uploadError = uploadResults.find(
        (result) => result.status === 'rejected',
      );

      if (uploadError) {
        await this.uploadsService.deleteFiles(photoUrls);
        photoUrls = [];
        throw uploadError.reason;
      }

      const newReview = await this.dataSource.transaction(async (manager) => {
        const reservation = await manager.findOne(Reservation, {
          where: { id: reservationId },
          relations: ['review', 'client', 'petsitter', 'petsitter.petsitter'],
        });

        if (!reservation) {
          throw new NotFoundException('No reservation found');
        }

        if (reservation.review) {
          throw new ConflictException(
            'Review already exists for this reservation',
          );
        }

        if (role !== UserRole.CLIENT || reservation.clientUser.id !== userId) {
          throw new UnauthorizedException('No Permission to create a review');
        }

        if (reservation.status !== ReservationStatus.COMPLETED) {
          throw new UnprocessableEntityException(
            'Cannot create a review unless the reservation is completed',
          );
        }

        const review = manager.create(Review, {
          reservation,
          star,
          body,
          photos: photoUrls.length > 0 ? photoUrls : null,
        });

        return manager.save(review);
      });

      await this.redisReviewService.deleteSummary(
        newReview.reservation.petsitterUser.id,
      );

      return { id: newReview.id };
    } catch (e) {
      await this.uploadsService.deleteFiles(photoUrls);

      if (e instanceof HttpException) throw e;

      throw new InternalServerErrorException(
        e instanceof Error ? e.message : String(e),
      );
    }
  }

  // TODO: cursor pagination
  async find(findReviewsDto: FindReviewsDto) {
    const { photo, page, limit } = findReviewsDto;

    try {
      const qb = this.reviewsRepository
        .createQueryBuilder('review')
        .leftJoin('review.reservation', 'reservation')
        .leftJoin('reservation.clientUser', 'clientUser')
        .leftJoin('reservation.petsitterUser', 'petsitterUser')
        .leftJoin('reservation.pets', 'pets')
        .select([
          'review',
          'reservation.id',
          'clientUser.id',
          'clientUser.nickname',
          'clientUser.photo',
          'petsitterUser.id',
          'petsitterUser.nickname',
          'petsitterUser.photo',
          'pets',
        ])
        .orderBy('review.createdAt', 'DESC')
        .skip((page - 1) * limit)
        .take(limit);

      if (photo === true) {
        qb.andWhere('COALESCE(cardinality(review.photos), 0) > 0');
      }

      const [reviews, total] = await qb.getManyAndCount();

      return {
        results: reviews,
        pagination: {
          total,
          totalPages: Math.ceil(total / limit),
          page,
          limit,
        },
      };
    } catch (e) {
      if (e instanceof HttpException) throw e;
      throw new InternalServerErrorException(
        e instanceof Error ? e.message : String(e),
      );
    }
  }

  async findByPetsitter(petsitterId: number, dto: OffsetPaginationDto) {
    const { page, limit } = dto;

    const [reviews, total] = await this.reviewsRepository.findAndCount({
      where: { reservation: { petsitterUser: { id: petsitterId } } },
      relations: ['reservation', 'reservation.clientUser'],
      select: {
        reservation: {
          id: true,
          clientUser: {
            id: true,
            nickname: true,
            photo: true,
          },
        },
      } as any,

      skip: (page - 1) * limit,
      take: limit,
    });

    return {
      results: reviews,
      pagination: {
        total,
        totalPages: Math.ceil(total / limit),
        page,
        limit,
      },
    };
  }

  async getPetsitterReviewSummary(userId: number) {
    const cached = await this.redisReviewService.getSummary(userId);

    if (cached) return cached;

    const result = await this.reviewsRepository
      .createQueryBuilder('review')
      .innerJoin('review.reservation', 'reservation')
      .innerJoin('reservation.petsitterUser', 'petsitterUser')
      .select('COUNT(review.id)', 'reviewCount')
      .addSelect('COALESCE(SUM(review.star), 0)', 'totalStarSum')
      .where('petsitterUser.id = :userId', { userId })
      .getRawOne();

    this.logger.debug({ userId, result });

    const reviewCount = Number(result.reviewCount);
    const totalStarSum = Number(result.totalStarSum);

    const summary = {
      reviewCount,
      totalStarSum,
      averageStar: reviewCount > 0 ? totalStarSum / reviewCount : null,
    };

    await this.redisReviewService.setSummary(userId, summary);

    return summary;
  }

  async getPetsitterReviewDistribution(userId: number) {
    const rows = await this.reviewsRepository
      .createQueryBuilder('review')
      .innerJoin('review.reservation', 'reservation')
      .innerJoin('reservation.petsitterUser', 'petsitterUser')
      .select('review.star', 'star')
      .addSelect('COUNT(review.id)', 'count')
      .where('petsitterUser.id = :userId', { userId })
      .groupBy('review.star')
      .getRawMany<{ star: string; count: string }>();

    const counts = new Map<number, number>();

    for (const row of rows) {
      counts.set(Number(row.star), Number(row.count));
    }

    return [1, 2, 3, 4, 5].map((star) => ({
      star,
      count: counts.get(star) ?? 0,
    }));
  }

  async findOne(id: number) {
    try {
      const review = await this.reviewsRepository.findOne({
        where: { id },
        relations: [
          'reservation',
          'reservation.client',
          'reservation.client.client',
          'reservation.petsitterUser',
          'reservation.petsitterUser.petsitterProfile',
        ],
        select: {
          id: true,
          star: true,
          reservation: {
            id: true,
            client: {
              id: true,
              nickname: true,
              photo: true,
            },
            petsitterUser: {
              id: true,
              nickname: true,
              photo: true,
            },
          },
        } as any,
      });

      return review;
    } catch (e) {
      if (e instanceof HttpException) throw e;
      throw new InternalServerErrorException(
        e instanceof Error ? e.message : String(e),
      );
    }
  }

  async update(
    jwtUser: JwtUser,
    id: number,
    updateReviewDto: UpdateReviewDto,
    files: Array<Express.Multer.File>,
  ) {
    const { id: userId, role } = jwtUser;
    const { deletePhotos, star, body } = updateReviewDto;

    let newPhotoUrls: string[] = [];

    try {
      const uploadResults = await Promise.allSettled(
        (files ?? []).map((file) =>
          this.uploadsService.uploadFile(file, 'reviews'),
        ),
      );

      newPhotoUrls = uploadResults
        .filter(
          (result): result is PromiseFulfilledResult<string> =>
            result.status === 'fulfilled',
        )
        .map((result) => result.value);

      const uploadError = uploadResults.find(
        (result) => result.status === 'rejected',
      );

      if (uploadError) {
        await this.uploadsService.deleteFiles(newPhotoUrls);
        newPhotoUrls = [];
        throw uploadError.reason;
      }

      const updatedReview = await this.dataSource.transaction(
        async (manager) => {
          const review = await manager.findOne(Review, {
            where: { id },
            relations: [
              'reservation',
              'reservation.client',
              'reservation.petsitterUser',
              'reservation.petsitterUser.petsitterProfile',
            ],
          });

          if (!review) throw new NotFoundException('No review found');
          if (
            review.reservation.clientUser.id !== userId ||
            role !== UserRole.CLIENT
          ) {
            throw new UnauthorizedException('No Permission to update');
          }

          let updatedPhotos = review.photos ?? [];
          if (deletePhotos?.length) {
            updatedPhotos = updatedPhotos.filter(
              (url) => !deletePhotos.includes(url),
            );
          }

          review.body = body;
          review.star = star;
          review.photos = [...updatedPhotos, ...newPhotoUrls];

          return manager.save(review);
        },
      );

      // DB 커밋 후 기존 파일 삭제. 실패해도 DB 변경은 되돌리지 않는다.
      if (deletePhotos?.length) {
        await this.uploadsService.deleteFiles(deletePhotos);
      }

      await this.redisReviewService.deleteSummary(
        updatedReview.reservation.petsitterUser.id,
      );

      return { id: updatedReview.id };
    } catch (e) {
      await this.uploadsService.deleteFiles(newPhotoUrls);

      if (e instanceof HttpException) throw e;
      throw new InternalServerErrorException(
        e instanceof Error ? e.message : String(e),
      );
    }
  }

  async delete(jwtUser: JwtUser, id: number) {
    const { id: userId, role } = jwtUser;
    const reviewId = id;

    try {
      const deletedReview = await this.dataSource.transaction(
        async (manager) => {
          const review = await manager.findOne(Review, {
            where: { id: reviewId },
            relations: [
              'reservation.client',
              'reservation.petsitterUser',
              'reservation.petsitterUser.petsitterProfile',
            ],
          });

          if (!review) throw new NotFoundException('No review found');

          if (
            review.reservation.clientUser.id !== userId ||
            role !== UserRole.CLIENT
          ) {
            throw new ForbiddenException('No permission to delete.');
          }

          const photoUrls = [...(review.photos ?? [])];

          await manager.remove(review);

          return {
            id: review.id,
            photoUrls,
            userId: review.reservation.petsitterUser.id,
          };
        },
      );

      // DB 커밋이 끝난 뒤에만 외부 스토리지 파일을 삭제한다.
      await this.uploadsService.deleteFiles(deletedReview.photoUrls);
      await this.redisReviewService.deleteSummary(deletedReview.userId);

      return { id: deletedReview.id };
    } catch (e) {
      if (e instanceof HttpException) throw e;

      throw new InternalServerErrorException(
        e instanceof Error ? e.message : String(e),
      );
    }
  }
}
