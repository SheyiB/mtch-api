import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { WsException } from '@nestjs/websockets';
import { Socket } from 'socket.io';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { RedisService } from '../../infra/redis/redis.service';
import { RedisKeys } from '../../common/constants/redis-keys';
import { WsEvents } from '../../common/constants/ws-events';
import { ErrorCode } from '../../common/constants/error-codes';

import { Server } from 'socket.io';

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);
  private server: Server | null = null;

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  setServer(server: Server) {
    this.server = server;
  }

  async joinChat(client: Socket, matchId: string, userId: string, username: string) {
    if (!matchId || !userId || !username) {
      throw new WsException({
        code: ErrorCode.INVALID_PAYLOAD,
        message: 'matchId, userId, and username are required for chat:join',
      });
    }

    // Verify match exists
    const matchExists = await this.prisma.match.findUnique({ where: { id: matchId }, select: { id: true } });
    if (!matchExists) {
      throw new WsException({
        code: ErrorCode.MATCH_NOT_FOUND,
        message: `Match with ID '${matchId}' not found`,
      });
    }

    client.data.userId = userId;
    client.data.username = username;
    client.data.chatMatchId = matchId;

    const redisClient = this.redis.getClient();
    const presenceKey = RedisKeys.chatPresence(matchId);
    const usersKey = RedisKeys.chatUsers(matchId);

    await redisClient.hset(usersKey, userId, username);
    const connectionCount = await redisClient.hincrby(presenceKey, userId, 1);

    const room = `chat:${matchId}`;
    client.join(room);

    // Emit chat:user_joined only on first connection for this userId
    if (connectionCount === 1) {
      const userCount = await redisClient.hlen(presenceKey);
      this.server?.to(room).emit(WsEvents.USER_JOINED, {
        matchId,
        userId,
        username,
        userCount,
      });
    }
  }

  async leaveChat(client: Socket, matchId: string) {
    const userId = client.data.userId;
    const username = client.data.username;
    if (!userId || !matchId) return;

    const redisClient = this.redis.getClient();
    const presenceKey = RedisKeys.chatPresence(matchId);
    const usersKey = RedisKeys.chatUsers(matchId);

    const count = await redisClient.hincrby(presenceKey, userId, -1);

    const room = `chat:${matchId}`;
    client.leave(room);

    if (count <= 0) {
      await redisClient.hdel(presenceKey, userId);
      await redisClient.hdel(usersKey, userId);
      const userCount = await redisClient.hlen(presenceKey);

      this.server?.to(room).emit(WsEvents.USER_LEFT, {
        matchId,
        userId,
        username,
        userCount,
      });
    }

    delete client.data.chatMatchId;
  }

  async sendMessage(client: Socket, matchId: string, text: string) {
    const userId = client.data.userId;
    const username = client.data.username;

    if (!userId || !username) {
      throw new WsException({
        code: ErrorCode.NOT_SUBSCRIBED,
        message: 'Must emit chat:join before sending chat messages',
      });
    }

    const trimmedText = text ? text.trim() : '';
    if (!trimmedText) {
      throw new WsException({
        code: ErrorCode.EMPTY_MESSAGE,
        message: 'Chat message cannot be empty',
      });
    }

    const maxLength = parseInt(this.configService.get('CHAT_MAX_MESSAGE_LENGTH') || '500', 10);
    if (trimmedText.length > maxLength) {
      throw new WsException({
        code: ErrorCode.MESSAGE_TOO_LONG,
        message: `Message exceeds maximum length of ${maxLength} characters`,
      });
    }

    // Rate Limiting via Redis Counter
    const redisClient = this.redis.getClient();
    const rateLimitKey = RedisKeys.chatRateLimit(matchId, userId);
    const maxLimit = parseInt(this.configService.get('CHAT_RATE_LIMIT_MAX') || '5', 10);
    const windowSec = parseInt(this.configService.get('CHAT_RATE_LIMIT_WINDOW_SEC') || '10', 10);

    const currentCount = await redisClient.incr(rateLimitKey);
    if (currentCount === 1) {
      await redisClient.expire(rateLimitKey, windowSec);
    }

    if (currentCount > maxLimit) {
      throw new WsException({
        code: ErrorCode.RATE_LIMITED,
        message: `Rate limit exceeded. Maximum ${maxLimit} messages per ${windowSec} seconds.`,
      });
    }

    // Persist to Postgres
    const chatMessage = await this.prisma.chatMessage.create({
      data: {
        matchId,
        userId,
        username,
        text: trimmedText,
      },
    });

    const room = `chat:${matchId}`;
    const payload = {
      matchId,
      message: {
        id: chatMessage.id,
        userId: chatMessage.userId,
        username: chatMessage.username,
        text: chatMessage.text,
        createdAt: chatMessage.createdAt,
      },
    };

    this.server?.to(room).emit(WsEvents.CHAT_MESSAGE, payload);
    return payload;
  }

  async setTyping(client: Socket, matchId: string, isTyping: boolean) {
    const userId = client.data.userId;
    if (!userId || !matchId) return;

    const redisClient = this.redis.getClient();
    const typingKey = RedisKeys.chatTyping(matchId, userId);

    if (isTyping) {
      await redisClient.set(typingKey, '1', 'EX', 4);
    } else {
      await redisClient.del(typingKey);
    }

    const room = `chat:${matchId}`;
    client.to(room).emit(WsEvents.TYPING, {
      matchId,
      userId,
      isTyping,
    });
  }

  async getPresence(matchId: string) {
    const redisClient = this.redis.getClient();
    const presenceKey = RedisKeys.chatPresence(matchId);
    const usersKey = RedisKeys.chatUsers(matchId);

    const userMap = await redisClient.hgetall(usersKey);
    const count = await redisClient.hlen(presenceKey);

    const users = Object.entries(userMap).map(([userId, username]) => ({
      userId,
      username,
    }));

    return { count, users };
  }
}
