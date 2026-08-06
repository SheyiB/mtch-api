import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { RedisService } from '../../infra/redis/redis.service';
import { RedisKeys } from '../../common/constants/redis-keys';
import { EventType, MatchStatus } from '@prisma/client';

export interface RecordEventInput {
  type: EventType;
  minute: number;
  teamId?: string;
  playerName?: string;
  detail?: any;
  status?: MatchStatus;
  homeScore?: number;
  awayScore?: number;
  stats?: any;
}

@Injectable()
export class EventsService {
  private readonly logger = new Logger(EventsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  /**
   * Single entrypoint for writing match events, updating Redis hot-state,
   * and publishing real-time events to Redis Pub/Sub.
   */
  async recordAndBroadcast(matchId: string, input: RecordEventInput) {
    const { type, minute, teamId, playerName, detail, status, homeScore, awayScore, stats } = input;

    // 1. Insert match event into Postgres
    const matchEvent = await this.prisma.matchEvent.create({
      data: {
        matchId,
        type,
        minute,
        teamId: teamId || null,
        playerName: playerName || null,
        detail: detail ? JSON.parse(JSON.stringify(detail)) : undefined,
      },
    });

    // 2. Update Match entity if status or score changed
    const updateData: any = { minute };
    if (status !== undefined) updateData.status = status;
    if (homeScore !== undefined) updateData.homeScore = homeScore;
    if (awayScore !== undefined) updateData.awayScore = awayScore;

    const updatedMatch = await this.prisma.match.update({
      where: { id: matchId },
      data: updateData,
    });

    // If stats updated, persist to DB
    let updatedStats = stats;
    if (stats) {
      updatedStats = await this.prisma.matchStat.upsert({
        where: { matchId },
        update: stats,
        create: {
          matchId,
          ...stats,
        },
      });
    }

    // 3. Update Redis hot-state hash
    const redisClient = this.redis.getClient();
    const stateKey = RedisKeys.matchState(matchId);
    await redisClient.hset(stateKey, {
      status: updatedMatch.status,
      minute: updatedMatch.minute.toString(),
      homeScore: updatedMatch.homeScore.toString(),
      awayScore: updatedMatch.awayScore.toString(),
    });

    // 4. Construct payload and publish to Redis Pub/Sub channel
    const eventPayload = {
      matchId,
      event: {
        id: matchEvent.id,
        type: matchEvent.type,
        minute: matchEvent.minute,
        teamId: matchEvent.teamId,
        playerName: matchEvent.playerName,
        detail: matchEvent.detail,
        createdAt: matchEvent.createdAt,
      },
      status: updatedMatch.status,
      minute: updatedMatch.minute,
      homeScore: updatedMatch.homeScore,
      awayScore: updatedMatch.awayScore,
      ...(updatedStats && { stats: updatedStats }),
    };

    const pubSubChannel = RedisKeys.matchEventsPubSub(matchId);
    await redisClient.publish(pubSubChannel, JSON.stringify(eventPayload));

    return eventPayload;
  }
}
