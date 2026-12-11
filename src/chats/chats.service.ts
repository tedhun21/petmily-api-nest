import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, In, Repository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import { JwtUser } from '@/auth/decorater/auth.decorator';
import { Message } from './entity/message.entity';
import { ChatRoom } from './entity/chat-room.entity';
import { ChatMember } from './entity/chat-member.entity';
import { RedisChatService } from '@/redis/chat/redis-chat.service';
import { FindMessagesDto } from './dto/find.messages.dto';
import { FindChatRoomsDto } from './dto/find.chatRooms.dto';
import { GetOrCreateChatRoomDto } from './dto/get-or-create.chatRoom.dto';
import { CreateMessageDto } from './dto/create.message.dto';
import { FindChatRoomByUsersDto } from './dto/find.chatRoomByUsersDto';
import { ReadMessageDto } from './dto/read.message.dto';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

@Injectable()
export class ChatsService {
  private readonly logger = new Logger(ChatsService.name);

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(ChatRoom)
    private readonly chatRoomsRepository: Repository<ChatRoom>,
    @InjectRepository(Message)
    private readonly messagesRepository: Repository<Message>,
    @InjectRepository(ChatMember)
    private readonly chatMembersRepository: Repository<ChatMember>,
    @InjectQueue('chat-room-cleanup')
    private readonly cleanupQueue: Queue,
    private readonly redisChatService: RedisChatService,
  ) {}

  async getOrCreateChatRoom(jwtUser: JwtUser, dto: GetOrCreateChatRoomDto) {
    const existing = await this.findChatRoomByUsers(jwtUser, dto);
    if (existing) {
      return existing;
    }

    try {
      return await this.createChatRoom(jwtUser, dto);
    } catch (error) {
      if (error instanceof ConflictException) {
        const room = await this.findChatRoomByUsers(jwtUser, dto);
        if (room) return room;
      }
      throw error;
    }
  }

  async findMyChatRooms(jwtUser: JwtUser, findChatRoomsDto: FindChatRoomsDto) {
    const { id: userId } = jwtUser;
    const { cursorId, cursorDate, limit } = findChatRoomsDto;

    const qb = this.chatRoomsRepository
      .createQueryBuilder('chatRoom')
      .innerJoin('chatRoom.chatMembers', 'me', 'me.userId = :userId', {
        userId,
      })
      .leftJoinAndSelect('chatRoom.chatMembers', 'chatMember')
      .leftJoin('chatMember.user', 'user')
      .addSelect(['user.id', 'user.nickname', 'user.photo', 'user.role'])
      .leftJoin('chatMember.lastReadMessage', 'lastReadMessage')
      .addSelect(['lastReadMessage.id', 'lastReadMessage.createdAt'])
      .innerJoin('chatRoom.lastMessage', 'lastMessage')
      .addSelect([
        'lastMessage.id',
        'lastMessage.content',
        'lastMessage.createdAt',
      ]);

    // 커서 기반 필터링 (lastMessage.createdAt 기준)
    if (cursorDate && cursorId) {
      qb.andWhere(
        `(DATE_TRUNC('milliseconds', lastMessage.createdAt) < DATE_TRUNC('milliseconds', CAST(:cursorDate AS timestamptz)) OR (DATE_TRUNC('milliseconds', lastMessage.createdAt) = DATE_TRUNC('milliseconds', CAST(:cursorDate AS timestamptz)) AND lastMessage.id < :cursorId))`,
        { cursorDate, cursorId },
      );
    }

    qb.orderBy('lastMessage.createdAt', 'DESC')
      .addOrderBy('lastMessage.id', 'DESC')
      .limit(limit);

    const chatRooms = await qb.getMany();
    const hasNextPage = chatRooms.length === limit;

    const results = chatRooms.map((room) => {
      const meMember = room.chatMembers.find((m) => m.user?.id === userId);
      const otherMembers = room.chatMembers.filter(
        (m) => m.user?.id !== userId,
      );

      // nullable relation은 값이 없을 때도 API 응답에 null로 명시한다.
      const normalizedMeMember = meMember
        ? { ...meMember, lastReadMessage: meMember.lastReadMessage ?? null }
        : null;

      return {
        ...room,
        chatMembers: {
          meMember: normalizedMeMember,
          otherMembers,
        },
      };
    });

    const lastRoom = results[results.length - 1] ?? null;
    const nextCursor =
      hasNextPage && lastRoom?.lastMessage
        ? {
            id: lastRoom.lastMessage.id,
            updatedAt: lastRoom.lastMessage.createdAt,
          }
        : null;

    return {
      results,
      pagination: {
        hasNextPage,
        nextCursor,
      },
    };
  }

  async findChatRoom(jwtUser: JwtUser, id: number) {
    const { id: userId } = jwtUser;

    try {
      const chatRoom = await this.chatRoomsRepository
        .createQueryBuilder('chatRoom')
        .leftJoinAndSelect('chatRoom.chatMembers', 'chatMember')
        .leftJoin('chatMember.user', 'user')
        .addSelect(['user.id', 'user.nickname', 'user.photo', 'user.role'])
        .leftJoin('chatMember.lastReadMessage', 'lastReadMessage')
        .addSelect(['lastReadMessage.id', 'lastReadMessage.createdAt'])
        .leftJoinAndSelect('chatRoom.lastMessage', 'lastMessage')
        .where('chatRoom.id = :chatRoomId', { chatRoomId: id })
        .getOne();

      if (!chatRoom) {
        throw new NotFoundException('Chat room not found');
      }

      // 현재 사용자 정보 찾기
      const meMember = chatRoom.chatMembers.find(
        (member) => member.user.id === userId,
      );

      if (!meMember) {
        throw new NotFoundException('User is not a member of this room');
      }

      // 상대방 정보 필터링
      const otherMembers = chatRoom.chatMembers.filter(
        (member) => member.user.id !== userId,
      );

      const normalizedMeMember = {
        ...meMember,
        lastReadMessage: meMember.lastReadMessage ?? null,
      };

      return {
        id: chatRoom.id,
        chatMembers: { meMember: normalizedMeMember, otherMembers },
        lastMessage: chatRoom.lastMessage,
        createdAt: chatRoom.createdAt,
        updatedAt: chatRoom.updatedAt,
      };
    } catch (e) {
      if (e instanceof HttpException) throw e;
      throw new InternalServerErrorException(
        e instanceof Error ? e.message : String(e),
      );
    }
  }

  async findChatRoomByUsers(
    jwtUser: JwtUser,
    findChatRoomByUsersDto: FindChatRoomByUsersDto,
  ) {
    const { id: userId } = jwtUser;
    const { otherUserIds } = findChatRoomByUsersDto;
    const memberIds = [userId, ...otherUserIds];

    const chatRoom = await this.findChatRoomByMemberIds(memberIds);

    if (!chatRoom) {
      return null;
    }

    return this.formatChatRoomWithMembers(chatRoom, userId);
  }

  async findMessages(
    jwtUser: JwtUser,
    id: number,
    findMessagesDto: FindMessagesDto,
  ) {
    const { id: userId } = jwtUser;
    const chatRoomId = id;
    const { cursorId, limit } = findMessagesDto;

    // 1. 참여 멤버 확인
    const isMember = await this.chatMembersRepository.exists({
      where: { chatRoom: { id: chatRoomId }, user: { id: userId } },
    });

    if (!isMember) {
      throw new NotFoundException('Chat room not found or not a member');
    }

    const qb = this.messagesRepository
      .createQueryBuilder('message')
      .leftJoin('message.sender', 'sender')
      .addSelect([
        'sender.id',
        'sender.nickname',
        'sender.photo',
        'sender.role',
      ])
      .where('message.chatRoomId = :chatRoomId', { chatRoomId })
      .orderBy('message.createdAt', 'DESC')
      .addOrderBy('message.id', 'DESC')
      .limit(limit);

    if (cursorId) {
      const cursorMessage = await this.messagesRepository.findOne({
        where: { id: cursorId },
        select: ['id', 'createdAt'],
      });

      if (!cursorMessage) {
        throw new NotFoundException('Cursor message not found');
      }

      qb.andWhere(
        `(DATE_TRUNC('milliseconds', message.createdAt) < DATE_TRUNC('milliseconds', CAST(:createdAt AS timestamptz)) OR (DATE_TRUNC('milliseconds', message.createdAt) = DATE_TRUNC('milliseconds', CAST(:createdAt AS timestamptz)) AND message.id < :id))`,
        { createdAt: cursorMessage.createdAt, id: cursorMessage.id },
      );
    }

    const [messages, total] = await qb.getManyAndCount();
    const hasNextPage = messages.length === limit;
    const lastMessage = messages[messages.length - 1] ?? null;

    const nextCursor =
      hasNextPage && lastMessage
        ? {
            id: lastMessage.id,
            createdAt: lastMessage.createdAt,
          }
        : null;

    return {
      results: messages,
      pagination: {
        total,
        totalPages: Math.ceil(total / limit),
        hasNextPage,
        nextCursor,
      },
    };
  }

  /**
   * 새로운 메시지를 생성하고 관련 후속 처리를 진행
   * 1. DB 트랜잭션을 통해 메시지를 저장하고 채팅방 상태를 업데이트
   * 2. 트랜잭션 성공 후 이벤트를 발행하여 Redis 카운트 업데이트 및 외부 알림(Kafka)을 처리
   */
  async createMessage(jwtUser: JwtUser, dto: CreateMessageDto) {
    const { id: senderId } = jwtUser;
    const { chatRoomId, otherUserIds, content } = dto;

    try {
      let chatRoom: ChatRoom | null = null;
      let memberIds: number[];

      if (chatRoomId) {
        chatRoom = await this.chatRoomsRepository.findOne({
          where: { id: chatRoomId },
          relations: { chatMembers: { user: true } },
        });

        if (!chatRoom) {
          throw new NotFoundException('No ChatRoom found');
        }

        memberIds = chatRoom.chatMembers.map((member) => member.user.id);
      } else if (otherUserIds?.length) {
        memberIds = [...new Set([senderId, ...otherUserIds])];
        chatRoom = await this.findChatRoomByMemberIds(memberIds);
      } else {
        throw new BadRequestException(
          'Either chatRoomId or otherUserIds required',
        );
      }

      // 트랜잭션
      // 1. chatRoom에 내가 속했는지 조회
      // 2. message 생성
      // 3. chatMembmer update
      // 4. chatRoom.lastMessage update
      const result = await this.dataSource.transaction(async (manager) => {
        const me = chatRoom.chatMembers.find(
          (member) => member.user.id === senderId,
        );

        if (!me) {
          throw new NotFoundException('User is not a member of this room');
        }

        const savedMessage = await manager.save(
          manager.create(Message, {
            content,
            sender: { id: senderId },
            chatRoom: { id: chatRoom.id },
          }),
        );

        await manager.update(
          ChatRoom,
          { id: chatRoom.id },
          { lastMessage: savedMessage },
        );

        await manager.update(
          ChatMember,
          { chatRoom: { id: chatRoom.id }, user: { id: senderId } },
          { lastReadMessage: savedMessage },
        );

        return {
          savedMessage,
          memberIds: chatRoom.chatMembers.map((member) => member.user.id),
        };
      });

      return result;
    } catch (e) {
      if (e instanceof HttpException) throw e;
      throw new InternalServerErrorException(
        e instanceof Error ? e.message : String(e),
      );
    }
  }

  // TODO: chatMember에 포함되지 않은 unreadCount 어떻게 설계해야하나? (redis로 해야하나?)
  // 1. redis 검사 (TTL 유효성)
  // 2. 있으면 그거 주기
  // 3. 없으면 새로 계산해서 레디스에 저장 및 리턴
  async getUnreadMessageCountByUser(jwtUser: JwtUser) {
    return this.calculateUnreadCounts(jwtUser.id);
  }

  // 1. chatMember 조회
  // 2. lastReadMessage 조회
  // 3. 요청 받은 lastReadMessageId의 메시지 조회
  // 4. 요청 메시지가 현재 lastReadMessage 보다 최신인지 비교ㅛ
  // 5. 최신일 때만 업데이트
  async markMessagesAsRead(
    jwtUser: JwtUser,
    chatRoomId: number,
    dto: ReadMessageDto,
  ) {
    const { id: userId } = jwtUser;
    const { lastReadMessageId } = dto;

    // 나의 ChatMember 업데이트
    try {
      const meMember = await this.chatMembersRepository.findOne({
        where: { chatRoom: { id: chatRoomId }, user: { id: userId } },
        relations: { lastReadMessage: true },
      });

      if (!meMember) {
        throw new NotFoundException('ChatMember not found');
      }

      const message = await this.messagesRepository.findOne({
        where: { id: lastReadMessageId, chatRoom: { id: chatRoomId } },
      });

      if (!message) {
        throw new NotFoundException('Message not found');
      }

      const currentLastReadMessage = meMember.lastReadMessage;

      // 둘 다 TypeORM을 통해 JavaScript Date로 조회되므로
      // 밀리초 단위로 비교하고, 같은 밀리초면 id로 순서를 보완한다.
      const isOlderOrSame =
        currentLastReadMessage &&
        (message.createdAt.getTime() <
          currentLastReadMessage.createdAt.getTime() ||
          (message.createdAt.getTime() ===
            currentLastReadMessage.createdAt.getTime() &&
            message.id <= currentLastReadMessage.id));

      if (isOlderOrSame) {
        return {
          chatRoomId,
          readBy: userId,
          lastReadMessageId: currentLastReadMessage.id,
          lastReadMessageCreatedAt: currentLastReadMessage.createdAt,
        };
      }

      const updateResult = await this.chatMembersRepository.update(
        {
          id: meMember.id,
        },
        { lastReadMessage: { id: message.id } },
      );

      if (updateResult.affected !== 1) {
        throw new InternalServerErrorException('Failed to update read status');
      }

      return {
        chatRoomId,
        readBy: userId,
        lastReadMessageId: message.id,
        lastReadMessageCreatedAt: message.createdAt,
      };
    } catch (e) {
      if (e instanceof HttpException) throw e;
      throw new InternalServerErrorException(
        e instanceof Error ? e.message : String(e),
      );
    }
  }

  private async createChatRoom(
    jwtUser: JwtUser,
    createChatRoomDto: GetOrCreateChatRoomDto,
  ) {
    const { id: userId } = jwtUser;
    const { otherUserIds } = createChatRoomDto;

    const memberIds: number[] = [...otherUserIds, userId];

    const existingRoom = await this.findChatRoomByMemberIds(memberIds);

    if (existingRoom) {
      throw new ConflictException('ChatRoom already exists');
    }

    // 트랜잭션
    // 1. ChatRoom 저장
    // 2. ChatMember 여러 개 저장
    try {
      const chatRoom = await this.dataSource.transaction(async (manager) => {
        const room = manager.create(ChatRoom, {});
        await manager.save(ChatRoom, room);

        const chatMembers = memberIds.map((id) =>
          manager.create(ChatMember, {
            user: { id },
            chatRoom: room,
          }),
        );

        await manager.save(ChatMember, chatMembers);

        return room;
      });

      // BullMQ 2시간 지연 작업 등록
      await this.cleanupQueue.add(
        'check-empty-room',
        {
          chatRoomId: chatRoom.id,
        },
        {
          delay: 2 * 60 * 60 * 1000, // 2시간
          removeOnComplete: true, // 성공시 자동 제거
          removeOnFail: true, // 실패시 자동 제거
        },
      );

      const roomWithMembers = await this.findChatRoomByMemberIds(memberIds);

      if (!roomWithMembers) {
        throw new InternalServerErrorException(
          'Failed to retrieve created chat room',
        );
      }

      return this.formatChatRoomWithMembers(roomWithMembers, userId);
    } catch (e) {
      if (e instanceof HttpException) throw e;
      throw new InternalServerErrorException(
        e instanceof Error ? e.message : String(e),
      );
    }
  }

  private formatChatRoomWithMembers(chatRoom: ChatRoom, userId: number) {
    const meMember = chatRoom.chatMembers?.find(
      (member) => member.user?.id === userId,
    );
    const otherMembers =
      chatRoom.chatMembers?.filter((member) => member.user?.id !== userId) ??
      [];

    const normalizedMeMember = meMember
      ? { ...meMember, lastReadMessage: meMember.lastReadMessage ?? null }
      : null;

    const normalizedOtherMembers = otherMembers.map((member) => ({
      ...member,
      lastReadMessage: member.lastReadMessage ?? null,
    }));

    return {
      id: chatRoom.id,
      chatMembers: {
        meMember: normalizedMeMember,
        otherMembers: normalizedOtherMembers,
      },
      lastMessage: chatRoom.lastMessage ?? null,
      createdAt: chatRoom.createdAt,
      updatedAt: chatRoom.updatedAt,
    };
  }

  private async findChatRoomByMemberIds(
    memberIds: number[],
  ): Promise<ChatRoom | null> {
    // 중복 제거 및 유효성 검사
    const uniqueMemberIds = Array.from(new Set(memberIds));
    if (uniqueMemberIds.length === 0) return null;

    // 1. uniqueMemberIds와 정확히 구성원이 일치하는 방 ID 1개 찾기
    const matchedRoom = await this.chatRoomsRepository
      .createQueryBuilder('chatRoom')
      .innerJoin('chatRoom.chatMembers', 'member')
      .select('chatRoom.id', 'id')
      .groupBy('chatRoom.id')
      .having('COUNT(member.id) = :count', { count: uniqueMemberIds.length })
      .andHaving(
        'COUNT(CASE WHEN member.userId IN (:...memberIds) THEN 1 END) = :count',
        { memberIds: uniqueMemberIds, count: uniqueMemberIds.length },
      )
      .getRawOne<{ id: number }>();

    if (!matchedRoom) {
      return null;
    }

    // 2. 찾아낸 방 ID로 필요한 relation과 select를 포함해 완벽한 엔티티 조회
    return this.chatRoomsRepository.findOne({
      where: { id: matchedRoom.id },
      relations: {
        lastMessage: true,
        chatMembers: { user: true, lastReadMessage: true },
      },
      select: {
        id: true,
        lastMessage: true,
        chatMembers: {
          id: true,
          lastReadMessage: {
            id: true,
            createdAt: true,
          },
          user: {
            id: true,
            role: true,
            nickname: true,
            photo: true,
          },
        },
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  // unread count (유저, 방)
  // ChatMember.lastReadMessage 기준
  private async calculateUnreadCounts(
    userId: number,
    chatRoomIds?: number[],
  ): Promise<Record<number, number>> {
    const chatMembers = await this.chatMembersRepository.find({
      where: {
        user: { id: userId },
        ...(chatRoomIds?.length ? { chatRoom: { id: In(chatRoomIds) } } : {}),
      },
      relations: { chatRoom: true, lastReadMessage: true },
    });

    if (!chatMembers || chatMembers.length === 0) {
      return {};
    }

    const counts = await Promise.all(
      chatMembers.map(async (chatMember) => {
        const qb = this.messagesRepository
          .createQueryBuilder('message')
          .where('message.chatRoomId = :chatRoomId', {
            chatRoomId: chatMember.chatRoom.id,
          });

        if (chatMember.lastReadMessage) {
          qb.andWhere(
            `(DATE_TRUNC('milliseconds', message.createdAt) > DATE_TRUNC('milliseconds', CAST(:createdAt AS timestamptz)) OR (DATE_TRUNC('milliseconds', message.createdAt) = DATE_TRUNC('milliseconds', CAST(:createdAt AS timestamptz)) AND message.id > :messageId))`,
            {
              createdAt: chatMember.lastReadMessage.createdAt,
              messageId: chatMember.lastReadMessage.id,
            },
          );
        }

        const unreadMessages = await qb
          .select(['message.id', 'message.createdAt', 'message.content'])
          .getMany();

        const count = unreadMessages.length;

        return [chatMember.chatRoom.id, count] as const;
      }),
    );

    return Object.fromEntries(counts);
  }
}
