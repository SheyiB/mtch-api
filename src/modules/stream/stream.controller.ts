import {
  Controller,
  Get,
  Param,
  Req,
  Headers,
  Sse,
  ParseUUIDPipe,
  NotFoundException,
  MessageEvent,
  Logger,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { Request } from 'express';
import { Observable, Subject } from 'rxjs';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { RedisKeys } from '../../common/constants/redis-keys';

@ApiTags('SSE Stream')
@Controller('api/matches')
export class StreamController {
  private readonly logger = new Logger(StreamController.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  @Get(':id/events/stream')
  @Sse()
  @ApiOperation({ summary: 'Stream live match events via Server-Sent Events (SSE)' })
  @ApiResponse({ status: 200, description: 'SSE Event Stream' })
  @ApiResponse({ status: 400, description: 'INVALID_PAYLOAD - Invalid UUID format' })
  @ApiResponse({ status: 404, description: 'MATCH_NOT_FOUND - Match not found' })
  async streamEvents(
    @Param('id', new ParseUUIDPipe({ version: '4' })) matchId: string,
    @Req() req: Request,
    @Headers('last-event-id') lastEventId?: string,
  ): Promise<Observable<MessageEvent>> {
    // 1. Verify match exists
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      select: { id: true },
    });

    if (!match) {
      throw new NotFoundException(`Match with ID '${matchId}' not found`);
    }

    const subject = new Subject<MessageEvent>();
    const redisUrl = this.configService.get<string>('REDIS_URL') || 'redis://localhost:6379';
    const sseSubscriber = new Redis(redisUrl);
    const pubSubChannel = RedisKeys.matchEventsPubSub(matchId);

    // 2. Replay historical events if Last-Event-ID is provided
    if (lastEventId) {
      try {
        const lastEvent = await this.prisma.matchEvent.findUnique({
          where: { id: lastEventId },
          select: { createdAt: true },
        });

        if (lastEvent) {
          const missedEvents = await this.prisma.matchEvent.findMany({
            where: {
              matchId,
              createdAt: { gt: lastEvent.createdAt },
            },
            orderBy: { createdAt: 'asc' },
          });

          for (const ev of missedEvents) {
            subject.next({
              id: ev.id,
              type: 'match_event',
              data: JSON.stringify({
                matchId,
                event: {
                  id: ev.id,
                  type: ev.type,
                  minute: ev.minute,
                  teamId: ev.teamId,
                  playerName: ev.playerName,
                  detail: ev.detail,
                  createdAt: ev.createdAt,
                },
              }),
            } as MessageEvent);
          }
        }
      } catch (err) {
        this.logger.error(`Error replaying missed events for ${matchId}: ${err.message}`);
      }
    }

    // 3. Subscribe to Redis Pub/Sub channel for live events
    await sseSubscriber.subscribe(pubSubChannel);

    sseSubscriber.on('message', (channel, message) => {
      if (channel === pubSubChannel) {
        try {
          const parsed = JSON.parse(message);
          const eventId = parsed.event?.id || `${Date.now()}`;
          subject.next({
            id: eventId,
            type: 'match_event',
            data: message,
          } as MessageEvent);
        } catch (err) {
          this.logger.error(`Failed to parse SSE payload: ${err.message}`);
        }
      }
    });

    // 4. Setup 15s Heartbeat comment frame
    const heartbeatInterval = setInterval(() => {
      subject.next({
        type: 'heartbeat',
        data: ': heartbeat',
      } as MessageEvent);
    }, 15000);

    // 5. Cleanup on disconnect
    const cleanup = () => {
      clearInterval(heartbeatInterval);
      sseSubscriber.unsubscribe(pubSubChannel).catch(() => {});
      sseSubscriber.disconnect();
      subject.complete();
    };

    req.on('close', cleanup);
    req.on('end', cleanup);

    return subject.asObservable();
  }
}
