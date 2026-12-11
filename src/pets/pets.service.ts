import {
  ForbiddenException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { CreatePetDto } from './dto/create.pet.dto';
import { Repository } from 'typeorm';
import { Pet } from './entity/pet.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { JwtUser } from '@/auth/decorater/auth.decorator';
import { UpdatePetDto } from './dto/update.pet.dto';
import { UploadsService } from '@/uploads/uploads.service';
import { OffsetPaginationDto } from '@/common/dto/pagination.dto';

@Injectable()
export class PetsService {
  private readonly logger = new Logger(PetsService.name);

  constructor(
    @InjectRepository(Pet)
    private readonly petsRepository: Repository<Pet>,
    private readonly uploadsService: UploadsService,
  ) {}

  async create(
    jwtUser: JwtUser,
    createPetDto: CreatePetDto,
    file: Express.Multer.File,
  ) {
    const { id: userId } = jwtUser;

    let photoUrl = null;
    if (file) {
      photoUrl = await this.uploadsService.uploadFile(file, 'pets');
    }
    // Pet 엔티티 생성
    const pet = this.petsRepository.create({
      ...createPetDto,
      owner: { id: userId },
      ...(photoUrl && { photo: photoUrl }),
    });
    try {
      const createdPet = await this.petsRepository.save(pet);

      return { id: createdPet.id };
    } catch (e) {
      if (e instanceof HttpException) throw e;
      throw new InternalServerErrorException(
        e instanceof Error ? e.message : String(e),
      );
    }
  }

  async findOne(id: number) {
    try {
      const pet = await this.petsRepository.findOne({ where: { id } });

      if (!pet) {
        throw new NotFoundException('No pet found');
      }
      return pet;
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
    updatePetDto: UpdatePetDto,
    file: Express.Multer.File,
  ) {
    const { id: userId } = jwtUser;
    const petId = id;
    const { deletePhoto } = updatePetDto;

    const pet = await this.petsRepository.findOne({
      where: { id: petId, owner: { id: userId } },
    });

    if (!pet) {
      throw new NotFoundException('No pet found');
    }

    // 사진 처리 로직
    let photo: string | null | undefined;
    // undefined -> "아무것도 안 들어옴" (기존 URL 유지)
    // null -> "삭제만 요청" (DB에 null 저장)
    // string -> "새 URL" (새 이미지 URL 저장)

    // file만 있을 때
    if (file) {
      photo = await this.uploadsService.uploadFile(file, 'pets');

      // 기존의 사진이 있다면 삭제
      if (pet.photo) {
        await this.uploadsService.deleteFile({ url: pet.photo });
      }
    }
    // 삭제할 사진만 있을 때 (deletePhoto만 있을 때)
    else if (deletePhoto) {
      await this.uploadsService.deleteFile({ url: deletePhoto });

      photo = null;
    }

    const updateData = {
      ...pet,
      ...updatePetDto,
      // photo가 undefined가 아닐 때만 필드에 포함
      ...(photo !== undefined && { photo }),
    };

    try {
      const updatedPet = await this.petsRepository.save(updateData);

      return { id: updatedPet.id };
    } catch (e) {
      if (e instanceof HttpException) throw e;
      throw new InternalServerErrorException(
        e instanceof Error ? e.message : String(e),
      );
    }
  }
  async delete(jwtUser: JwtUser, id: number) {
    const { id: userId } = jwtUser;
    const petId = id;

    const pet = await this.petsRepository.findOne({
      where: { id: petId, owner: { id: userId } },
      relations: ['owner'],
    });

    if (!pet) {
      throw new NotFoundException('No pet found');
    }

    if (pet.owner.id !== userId) {
      throw new ForbiddenException(
        'You do not have permission to delete this pet',
      );
    }

    try {
      if (pet.photo) {
        await this.uploadsService.deleteFile({ url: pet.photo });
      }
      await this.petsRepository.remove(pet);

      return { id: petId };
    } catch (e) {
      if (e instanceof HttpException) throw e;
      throw new InternalServerErrorException(
        e instanceof Error ? e.message : String(e),
      );
    }
  }

  async find(userId: number, offsetPaginationDto: OffsetPaginationDto) {
    const { page, limit } = offsetPaginationDto;
    try {
      const [pets, total] = await this.petsRepository.findAndCount({
        where: { owner: { id: userId } },
        skip: (page - 1) * limit,
        take: limit,
      });

      return {
        results: pets,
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
}
