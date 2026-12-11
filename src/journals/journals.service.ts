import {
  ForbiddenException,
  BadRequestException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { Journal } from './entity/journal.entity';
import { Reservation } from '@/reservations/entity/reservation.entity';
import { CreateJournalDto } from './dto/create.journal.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { UpdateJournalDto } from './dto/update.journal.dto';
import { UploadsService } from '@/uploads/uploads.service';
import { JwtUser } from '@/auth/decorater/auth.decorator';
import { UserRole } from '@/users/users.constants';
import { FindJournalDto } from './dto/find.journal.dto';
import { FindJournalActivityDto } from './dto/find.journal-activity.dto';
import { JournalActivity } from './entity/journal-activity.entity';

@Injectable()
export class JournalsService {
  private readonly logger = new Logger(JournalsService.name);

  constructor(
    @InjectRepository(Journal)
    private readonly journalsRepository: Repository<Journal>,
    @InjectRepository(JournalActivity)
    private readonly journalActivitiesRepository: Repository<JournalActivity>,
    @InjectRepository(Reservation)
    private readonly reservationsRepository: Repository<Reservation>,
    private readonly uploadsService: UploadsService,
    private readonly dataSource: DataSource,
  ) {}

  async create(
    jwtUser: JwtUser,
    dto: CreateJournalDto,
    files: Array<Express.Multer.File>,
  ) {
    const { id: userId, role } = jwtUser;
    const { reservationId, activities } = dto;

    const uploadedUrls: string[] = [];

    try {
      const reservation = await this.reservationsRepository.findOne({
        where: { id: reservationId },
        relations: ['petsitter'],
      });

      if (!reservation) {
        throw new NotFoundException('No reservation found');
      }

      if (
        role !== UserRole.PETSITTER ||
        reservation.petsitterUser.id !== userId
      ) {
        throw new ForbiddenException('No permission to create a journal');
      }

      const activityEntities = await Promise.all(
        (activities ?? []).map(async (activity) => {
          const photos = await Promise.all(
            (activity.photoIndexes ?? []).map(async (index) => {
              const file = files?.[index];

              if (!file) {
                throw new BadRequestException(`Invalid photo index: ${index}`);
              }

              const url = await this.uploadsService.uploadFile(
                file,
                'journal-activities',
              );
              uploadedUrls.push(url);
              return url;
            }),
          );

          return {
            type: activity.type,
            value: activity.value?.toString(),
            note: activity.note,
            photos,
            pets: (activity.petIds ?? []).map((petId) => ({ id: petId })),
          };
        }),
      );

      const journal = this.journalsRepository.create({
        reservation: { id: reservationId },
        activities: activityEntities,
      });

      const savedJournal = await this.journalsRepository.save(journal);

      return { id: savedJournal.id };
    } catch (e) {
      await this.uploadsService.deleteFiles(uploadedUrls);

      if (e instanceof HttpException) {
        throw e;
      }

      throw new InternalServerErrorException(
        e instanceof Error ? e.message : String(e),
      );
    }
  }

  async find(jwtUser: JwtUser, dto: FindJournalDto) {
    const { id: userId, role } = jwtUser;
    const { reservationId, cursorId, cursorDate, limit = 20 } = dto;

    try {
      const qb = this.journalsRepository
        .createQueryBuilder('journal')
        .leftJoinAndSelect('journal.reservation', 'reservation')
        .leftJoinAndSelect('reservation.pets', 'pets')
        .leftJoinAndSelect('reservation.client', 'client')
        .leftJoinAndSelect('reservation.petsitter', 'petsitter');

      // role
      if (role === UserRole.CLIENT) {
        qb.andWhere('client.id = :userId', { userId });
      } else if (role === UserRole.PETSITTER) {
        qb.andWhere('petsitter.id = :userId', { userId });
      }

      if (reservationId) {
        qb.andWhere('reservation.id = :reservationId', { reservationId });
        where: {
        }
      }

      if (cursorDate && cursorId) {
        qb.andWhere(
          `(DATE_TRUNC('milliseconds', journal.createdAt) < DATE_TRUNC('milliseconds', CAST(:cursorDate AS timestamptz))
            OR (DATE_TRUNC('milliseconds', journal.createdAt) = DATE_TRUNC('milliseconds', CAST(:cursorDate AS timestamptz)) AND journal.id < :cursorId))`,
          { cursorDate, cursorId },
        );
      }

      qb.orderBy('journal.createdAt', 'DESC')
        .addOrderBy('journal.id', 'DESC')
        .take(limit + 1);

      const results = await qb.getMany();
      const hasNextPage = results.length > limit;

      if (hasNextPage) {
        results.pop();
      }

      const lastItem = results[results.length - 1];
      const nextCursor =
        hasNextPage && lastItem
          ? { id: lastItem.id, createdAt: lastItem.createdAt.toISOString() }
          : null;

      return {
        results,
        pagination: {
          limit,
          hasNextPage,
          nextCursor,
        },
      };
    } catch (e) {
      if (e instanceof HttpException) throw e;
      throw new InternalServerErrorException(
        e instanceof Error ? e.message : String(e),
      );
    }
  }

  async findOne(jwtUser: JwtUser, id: number) {
    const { id: userId } = jwtUser;
    const journalId = id;

    try {
      const journal = await this.journalsRepository.findOne({
        where: { id: journalId },
        relations: ['reservation.client', 'reservation.petsitter'],
        select: {
          id: true,
          createdAt: true,
          reservation: {
            id: true,
            client: {
              id: true,
              nickname: true,
              photo: true,
            },
            petsitter: {
              id: true,
              nickname: true,
              photo: true,
            },
          },
        } as any,
      });

      if (!journal) {
        throw new NotFoundException('Journal not found');
      }

      const { petsitterUser, clientUser } = journal.reservation;
      if (petsitterUser.id !== userId && clientUser.id !== userId) {
        throw new ForbiddenException(
          "You don't have permission to fetch the journal.",
        );
      }

      return journal;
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
    updateJournalDto: UpdateJournalDto,
    files: Array<Express.Multer.File>,
  ) {
    const { id: userId } = jwtUser;
    const { changes } = updateJournalDto;
    const newPhotoUrls: string[] = [];
    const deletedPhotoUrls = new Set<string>();

    try {
      await this.dataSource.transaction(async (manager) => {
        const journal = await manager.findOne(Journal, {
          where: { id },
          relations: ['reservation.petsitter', 'activities'],
        });

        if (!journal) throw new NotFoundException('Journal not found');
        if (journal.reservation.petsitterUser.id !== userId) {
          throw new ForbiddenException('No permission to update the journal');
        }

        for (const change of changes ?? []) {
          const data = change.activity;
          if (change.action === 'DELETE') {
            const target = journal.activities.find(
              (item) => item.id === change.id,
            );
            if (!target)
              throw new NotFoundException(
                `Journal activity ${change.id} not found`,
              );
            target.photos?.forEach((url) => deletedPhotoUrls.add(url));
            await manager.remove(JournalActivity, target);
            continue;
          }

          const target = change.id
            ? journal.activities.find((item) => item.id === change.id)
            : manager.create(JournalActivity, { journal });
          if (!target)
            throw new NotFoundException(
              `Journal activity ${change.id} not found`,
            );

          const uploaded = await Promise.all(
            (data?.photoIndexes ?? []).map(async (index) => {
              const file = files?.[index];
              if (!file)
                throw new BadRequestException(`Invalid photo index: ${index}`);
              const url = await this.uploadsService.uploadFile(
                file,
                'journal-activities',
              );
              newPhotoUrls.push(url);
              return url;
            }),
          );

          const removed = new Set(data?.deletePhotos ?? []);
          (data?.deletePhotos ?? []).forEach((url) => {
            if (target.photos?.includes(url)) deletedPhotoUrls.add(url);
          });
          target.photos = [
            ...(target.photos ?? []).filter((url) => !removed.has(url)),
            ...uploaded,
          ];
          if (data?.type !== undefined) target.type = data.type;
          if (data?.value !== undefined) target.value = String(data.value);
          if (data?.note !== undefined) target.note = data.note;
          if (data?.recordedAt !== undefined)
            target.recordedAt = new Date(data.recordedAt);
          if (data?.petIds !== undefined)
            target.pets = data.petIds.map((petId) => ({ id: petId })) as any;
          await manager.save(JournalActivity, target);
        }
      });

      await this.uploadsService.deleteFiles([...deletedPhotoUrls]);
      return { id };
    } catch (e) {
      await this.uploadsService.deleteFiles([...newPhotoUrls]);

      if (e instanceof HttpException) throw e;
      throw new InternalServerErrorException(
        e instanceof Error ? e.message : String(e),
      );
    }
  }

  async delete(jwtUser: JwtUser, id: number) {
    const { id: userId } = jwtUser;
    try {
      const deletedJournal = await this.dataSource.transaction(
        async (manager) => {
          const journal = await manager.findOne(Journal, {
            where: { id },
            relations: ['reservation.client', 'reservation.petsitter'],
          });

          if (!journal) {
            throw new NotFoundException('No journal found');
          }

          const { petsitterUser, clientUser } = journal.reservation;
          if (petsitterUser.id !== userId && clientUser.id !== userId) {
            throw new ForbiddenException(
              "You don't have permission to delete the journal.",
            );
          }
          // TODO
          // const photoUrls = [...(journal.photos ?? [])];
          await manager.remove(journal);

          return { id: journal.id };
        },
      );

      return { id: deletedJournal.id };
    } catch (e) {
      if (e instanceof HttpException) throw e;
      throw new InternalServerErrorException(
        e instanceof Error ? e.message : String(e),
      );
    }
  }

  async findActivities(
    jwtUser: JwtUser,
    id: number,
    dto: FindJournalActivityDto,
  ) {
    const { id: userId, role: userRole } = jwtUser;
    const { cursorId, cursorDate, limit = 20 } = dto;

    try {
      const qb = this.journalActivitiesRepository
        .createQueryBuilder('activity')
        .leftJoinAndSelect('activity.journal', 'journal')
        .leftJoinAndSelect('journal.reservation', 'reservation')
        .leftJoinAndSelect('reservation.client', 'client')
        .leftJoinAndSelect('reservation.petsitter', 'petsitter')
        .leftJoinAndSelect('activity.pets', 'pet')
        .where('journal.id = :journalId', { journalId: id });

      if (userRole === UserRole.CLIENT) {
        qb.andWhere('client.id = :userId', { userId });
      } else if (userRole === UserRole.PETSITTER) {
        qb.andWhere('petsitter.id = :userId', { userId });
      }

      if (cursorDate && cursorId) {
        qb.andWhere(
          `(DATE_TRUNC('milliseconds', activity.recordedAt) > DATE_TRUNC('milliseconds', CAST(:cursorDate AS timestamptz))
            OR (DATE_TRUNC('milliseconds', activity.recordedAt) = DATE_TRUNC('milliseconds', CAST(:cursorDate AS timestamptz)) AND activity.id > :cursorId))`,
          { cursorDate, cursorId },
        );
      }

      const [results, total] = await qb
        .orderBy('activity.recordedAt', 'ASC')
        .addOrderBy('activity.id', 'ASC')
        .take(limit + 1)
        .getManyAndCount();

      const hasNextPage = results.length > limit;
      if (hasNextPage) results.pop();

      const lastActivity = results[results.length - 1];
      return {
        results,
        total,

        pagination: {
          limit,
          totalPages: Math.ceil(total / limit),
          hasNextPage,
          nextCursor:
            hasNextPage && lastActivity
              ? {
                  id: lastActivity.id,
                  date: lastActivity.recordedAt.toISOString(),
                }
              : null,
        },
      };
    } catch (e) {
      if (e instanceof HttpException) throw e;
      throw new InternalServerErrorException(
        e instanceof Error ? e.message : String(e),
      );
    }
  }
}
