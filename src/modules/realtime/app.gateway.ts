import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayInit,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
  WsException,
} from '@nestjs/websockets';
import { UseFilters, Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { RedisService } from '../../infra/redis/redis.service';
import { ChatService } from '../chat/chat.service';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { WsEvents } from '../../common/constants/ws-events';
import { RedisKeys } from '../../common/constants/redis-keys';
import { ErrorCode } from '../../common/constants/error-codes';
import { WsExceptionFilter } from '../../common/filters/ws-exception.filter';

@UseFilters(WsExceptionFilter)
@WebSocketGateway({
  cors: {
    origin: '*',
  },
  pingInterval: 25000,
  pingTimeout: 20000,
})
export class AppGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(AppGateway.name);
  private subscribedChannels = new Set<string>();

  constructor(
    private readonly redis: RedisService,
    private readonly chatService: ChatService,
    private readonly prisma: PrismaService,
  ) {}

  afterInit(server: Server) {
    this.logger.log('WebSocket Gateway initialized.');

    // Attach server reference to ChatService for presence broadcasts
    this.chatService.setServer(server);

    // Listen to Redis Pub/Sub events across all match channels
    const subscriber = this.redis.getSubscriber();
    subscriber.on('message', (channel: string, message: string) => {
      this.handleRedisPubSubMessage(channel, message);
    });
  }

  handleConnection(client: Socket) {
    this.logger.log(`Client connected: ${client.id}`);
  }

  async handleDisconnect(client: Socket) {
    this.logger.log(`Client disconnected: ${client.id}`);
    if (client.data.chatMatchId) {
      await this.chatService.leaveChat(client, client.data.chatMatchId);
    }
  }

  @SubscribeMessage(WsEvents.SUBSCRIBE_MATCH)
  async handleSubscribeMatch(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { matchId: string },
  ) {
    if (!data || !data.matchId) {
      throw new WsException({
        code: ErrorCode.INVALID_PAYLOAD,
        message: 'matchId is required to subscribe to match updates',
      });
    }

    const matchId = data.matchId;

    // Verify match exists
    const match = await this.prisma.match.findUnique({ where: { id: matchId }, select: { id: true } });
    if (!match) {
      throw new WsException({
        code: ErrorCode.MATCH_NOT_FOUND,
        message: `Match with ID '${matchId}' not found`,
      });
    }

    const room = `match:${matchId}`;
    client.join(room);

    // Subscribe Redis subscriber client to channel if not already subscribed
    const channel = RedisKeys.matchEventsPubSub(matchId);
    if (!this.subscribedChannels.has(channel)) {
      await this.redis.getSubscriber().subscribe(channel);
      this.subscribedChannels.add(channel);
      this.logger.log(`Gateway subscribed to Redis Pub/Sub channel: ${channel}`);
    }

    return { success: true, matchId };
  }

  @SubscribeMessage(WsEvents.UNSUBSCRIBE_MATCH)
  handleUnsubscribeMatch(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { matchId: string },
  ) {
    if (data && data.matchId) {
      const room = `match:${data.matchId}`;
      client.leave(room);
    }
    return { success: true };
  }

  @SubscribeMessage(WsEvents.JOIN_CHAT)
  async handleJoinChat(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { matchId: string; userId: string; username: string },
  ) {
    await this.chatService.joinChat(client, data.matchId, data.userId, data.username);
    return { success: true };
  }

  @SubscribeMessage(WsEvents.LEAVE_CHAT)
  async handleLeaveChat(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { matchId: string },
  ) {
    await this.chatService.leaveChat(client, data.matchId);
    return { success: true };
  }

  @SubscribeMessage(WsEvents.SEND_CHAT)
  async handleSendChat(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { matchId: string; text: string },
  ) {
    return this.chatService.sendMessage(client, data.matchId, data.text);
  }

  @SubscribeMessage(WsEvents.TYPING_START)
  async handleTypingStart(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { matchId: string },
  ) {
    await this.chatService.setTyping(client, data.matchId, true);
  }

  @SubscribeMessage(WsEvents.TYPING_STOP)
  async handleTypingStop(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { matchId: string },
  ) {
    await this.chatService.setTyping(client, data.matchId, false);
  }

  @SubscribeMessage(WsEvents.PING)
  handlePing(@ConnectedSocket() client: Socket) {
    client.emit(WsEvents.PONG, { ts: Date.now() });
  }

  private handleRedisPubSubMessage(channel: string, message: string) {
    try {
      const matchId = channel.split(':')[1];
      if (!matchId) return;

      const parsed = JSON.parse(message);
      const room = `match:${matchId}`;

      if (parsed.event) {
        this.server.to(room).emit(WsEvents.MATCH_EVENT, {
          matchId,
          event: parsed.event,
        });
      }

      if (parsed.homeScore !== undefined && parsed.awayScore !== undefined) {
        this.server.to(room).emit(WsEvents.SCORE_UPDATE, {
          matchId,
          homeScore: parsed.homeScore,
          awayScore: parsed.awayScore,
          minute: parsed.minute,
        });
      }

      if (parsed.status) {
        this.server.to(room).emit(WsEvents.STATUS_CHANGE, {
          matchId,
          status: parsed.status,
          minute: parsed.minute,
        });
      }

      if (parsed.stats) {
        this.server.to(room).emit(WsEvents.STATS_UPDATE, {
          matchId,
          stats: parsed.stats,
        });
      }
    } catch (err) {
      this.logger.error(`Failed to handle Redis Pub/Sub message: ${err.message}`);
    }
  }
}
