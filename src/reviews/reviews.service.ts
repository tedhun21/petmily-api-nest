import {
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { JwtUser } from 'src/auth/decorater/auth.decorator';
import { CreateReviewDto } from './dto/create.review.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Review } from './entity/review.entity';
import { DataSource, IsNull, Not, Repository } from 'typeorm';
import { ParamDto } from 'src/common/dto/param.dto';
import { UpdateReviewDto } from './dto/update.review.dto';
import { FindReviewsDto } from './dto/find.review.dto';
import { UploadsService } from 'src/uploads/uploads.service';
import { UsersService } from 'src/users/users.service';
import { UserRole } from 'src/users/entity/user.entity';
import {
  Reservation,
  ReservationStatus,
} from 'src/reservations/entity/reservation.entity';

@Injectable()
export class ReviewsService {
  constructor(
    @InjectRepository(Review)
    private readonly reviewsRepository: Repository<Review>,
    private readonly uploadsService: UploadsService,
    private readonly usersService: UsersService,
    private readonly dataSource: DataSource,
  ) {}

  async create(
    jwtUser: JwtUser,
    createReviewDto: CreateReviewDto,
    files: Array<Express.Multer.File>,
  ) {
    const { id: userId, role } = jwtUser;
    const { reservationId, star, body } = createReviewDto;

    // 트랜잭션
    // 1. 예약 정보 조회
    // 2. 파일이 있으면 업로드
    // 3. 리뷰 객체 생성 및 저장
    // 4. 펫시터 별점 업데이트
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();

    await queryRunner.startTransaction();

    let photoUrls: string[] = [];

    try {
      // 1. 예약 정보 조회
      const reservation = await queryRunner.manager.findOne(Reservation, {
        where: { id: reservationId },
        relations: ['review', 'client', 'petsitter'],
      });

      // 유효성 검사
      if (!reservation) {
        throw new NotFoundException('No reservation found');
      }
      if (reservation.review) {
        throw new ConflictException(
          'Review already exists for this reservation',
        );
      }
      if (role !== UserRole.CLIENT || reservation.client.id !== userId) {
        throw new UnauthorizedException(
          "You don't have permission to create a review",
        );
      }
      if (reservation.status !== ReservationStatus.COMPLETED) {
        throw new UnprocessableEntityException(
          'Cannot create a review unless the reservation is completed',
        );
      }

      // 2. 파일 업로드
      if (files && files.length > 0) {
        photoUrls = await Promise.all(
          files.map(async (file) => await this.uploadsService.uploadFile(file)),
        );
      }

      // 3. 리뷰 객체 생성 및 저장
      const review = queryRunner.manager.create(Review, {
        reservation,
        star,
        body,
        user: { id: userId },
        ...(photoUrls.length > 0 && { photos: photoUrls }),
      });

      const newReview = await queryRunner.manager.save(review);

      // 4. 펫시터 별점 업데이트
      await this.usersService.updatePetsitterRating(
        reservation.petsitter.id,
        star,
        null,
        queryRunner,
      );

      await queryRunner.commitTransaction();

      return { id: newReview.id, message: 'Successfully created review' };
    } catch (e) {
      await queryRunner.rollbackTransaction();
      if (photoUrls.length > 0) {
        try {
          await Promise.all(
            photoUrls.map((url) => this.uploadsService.deleteFile({ url })),
          );
        } catch (deleteError) {
          console.error(
            'CRITICAL: Failed to rollback uploaded files. Orphaned files may exist.',
            { originalError: e, deleteError: deleteError },
          );
        }
      }
      throw new InternalServerErrorException('Fail to create a review');
    } finally {
      await queryRunner.release();
    }
  }

  async find(findReviewsDto: FindReviewsDto) {
    const { photo, page, pageSize } = findReviewsDto;

    const whereCondition = {} as any;
    if (photo === true) {
      whereCondition.photos = Not(IsNull()); // 사진 있는 리뷰만
    } else if (photo === false) {
      whereCondition.photos = IsNull(); // 사진 없는 리뷰만
    }

    try {
      const [reviews, total] = await this.reviewsRepository.findAndCount({
        where: whereCondition,
        order: { createdAt: 'desc' },
        relations: [
          'reservation.client',
          'reservation.pets',
          'reservation.petsitter',
        ],
        select: {
          reservation: {
            id: true,
            client: { id: true, nickname: true, photo: true },
            petsitter: { id: true, nickname: true, photo: true },
          },
        },
        take: +pageSize,
        skip: (+page - 1) * +pageSize,
      });

      const totalPages = Math.ceil(total / +pageSize);

      return {
        results: reviews,
        pagination: { total, totalPages, page: +page, pageSize: +pageSize },
      };
    } catch (e) {
      throw new InternalServerErrorException('Fail to fetch reviews');
    }
  }

  async findOne(params: ParamDto) {
    const { id: reviewId } = params;

    try {
      const review = await this.reviewsRepository.findOne({
        where: { id: +reviewId },
      });

      if (!review) {
        throw new NotFoundException('No review found');
      }

      return review;
    } catch (e) {
      throw new InternalServerErrorException('Fail to fetch the review');
    }
  }

  async update(
    jwtUser: JwtUser,
    params: ParamDto,
    updateReviewDto: UpdateReviewDto,
    files: Array<Express.Multer.File>,
  ) {
    const { id: userId, role } = jwtUser;
    const { id: reviewId } = params;
    const { deletePhotos, star, body } = updateReviewDto;

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();

    await queryRunner.startTransaction();

    let newPhotoUrls: string[] = [];

    try {
      // 수정할 리뷰 정보 조회
      const review = await queryRunner.manager.findOne(Review, {
        where: { id: reviewId },
        relations: [
          'reservation',
          'reservation.petsitter',
          'reservation.client',
        ],
      });

      if (!review) {
        throw new NotFoundException('No review found');
      }

      // 권한 확인
      const isReviewAuthor = review.reservation.client.id === userId;
      const isClient = role === UserRole.CLIENT;
      if (!isReviewAuthor || !isClient) {
        throw new UnauthorizedException(
          "You don't have permission to update the review",
        );
      }

      const oldStar = review.star;

      review.photos = review.photos ?? [];

      // 기존 사진 삭제
      if (deletePhotos && deletePhotos.length > 0) {
        await Promise.all(
          deletePhotos.map(
            async (fileUrl) =>
              await this.uploadsService.deleteFile({ url: fileUrl }),
          ),
        );
        review.photos = review.photos.filter(
          (url: string) => !deletePhotos.includes(url),
        );
      }

      if (files && files.length > 0) {
        newPhotoUrls = await Promise.all(
          files.map(async (file) => await this.uploadsService.uploadFile(file)),
        );
        review.photos = [...review.photos, ...newPhotoUrls];
      }

      review.body = body;
      review.star = star;
      await queryRunner.manager.save(review);

      await this.usersService.updatePetsitterRating(
        review.reservation.petsitter.id,
        star,
        oldStar,
        queryRunner,
      );

      await queryRunner.commitTransaction();

      return { id: review.id, message: 'Successfully updated the review' };
    } catch (e) {
      await queryRunner.rollbackTransaction();

      if (newPhotoUrls.length > 0) {
        await Promise.all(
          newPhotoUrls.map(
            async (url) => await this.uploadsService.deleteFile({ url }),
          ),
        );
      }

      throw new InternalServerErrorException('Fail to update the review');
    } finally {
      await queryRunner.release();
    }
  }

  // 트랜잭션: 펫시터 별점 + 리뷰 카운트 + 리뷰 사진 삭제 + 리뷰 삭제
  async delete(jwtUser: JwtUser, paramDto: ParamDto) {
    const { id: userId, role } = jwtUser;
    const { id: reviewId } = paramDto;

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();

    await queryRunner.startTransaction();

    try {
      // 삭제할 리뷰 정보
      const reviewToDelete = await queryRunner.manager.findOne(Review, {
        where: { id: reviewId },
        relations: ['user', 'reservation', 'reservation.petsitter'],
      });

      if (!reviewToDelete) {
        throw new NotFoundException('No review found');
      }

      // 권한 확인
      const isReviewAuthor = reviewToDelete.reservation.client.id === userId;
      const isClientRole = role === UserRole.CLIENT;

      if (!isReviewAuthor || !isClientRole) {
        throw new ForbiddenException(
          "You don't have persmission to delete this review",
        );
      }

      // 리뷰 사진 삭제
      if (reviewToDelete.photos && reviewToDelete.photos.length > 0) {
        await Promise.all(
          reviewToDelete.photos.map(async (photoUrl) => {
            await this.uploadsService.deleteFile({ url: photoUrl });
          }),
        );
      }

      // 펫시터 별점 및 리뷰 카운트 업데이트
      if (reviewToDelete.reservation && reviewToDelete.reservation.petsitter) {
        await this.usersService.updatePetsitterRating(
          reviewToDelete.reservation.petsitter.id,
          null,
          reviewToDelete.star,
          queryRunner,
        );
      }

      // 리뷰 삭제
      await queryRunner.manager.delete(Review, reviewId);

      await queryRunner.commitTransaction();

      return { id: reviewId, message: 'Successfully deleted the review' };
    } catch (e) {
      await queryRunner.rollbackTransaction();
      throw new InternalServerErrorException('Fail to delete the review');
    } finally {
      await queryRunner.release();
    }
  }

  async findByPetsitter(params, query) {
    const { nickname } = params;
    const { page, pageSize } = query;

    const [reviews, total] = await this.reviewsRepository.findAndCount({
      where: { reservation: { petsitter: { nickname } } },
      relations: ['reservation', 'reservation.client'],
      select: {
        reservation: {
          id: true,
          client: {
            id: true,
            nickname: true,
            photo: true,
          },
        },
      },

      skip: (+page - 1) * +pageSize,
      take: +pageSize,
    });

    const totalPages = Math.ceil(total / +pageSize);

    return {
      results: reviews,
      pagination: {
        total,
        totalPages,
        page: +page,
        pageSize: +pageSize,
      },
    };
  }
}
