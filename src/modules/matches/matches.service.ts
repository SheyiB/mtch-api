import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { RedisService } from '../../infra/redis/redis.service';
import { RedisKeys } from '../../common/constants/redis-keys';
import { MatchResponseDto } from './dto/match-response.dto';
import { MatchDetailResponseDto } from './dto/match-detail-response.dto';
import { MatchStatus } from '@prisma/client';

@Injectable()
export class MatchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async findAll(): Promise<MatchResponseDto[]> {
    const matches = await this.prisma.match.findMany({
      include: {
        homeTeam: true,
        awayTeam: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const redisClient = this.redis.getClient();

    return Promise.all(
      matches.map(async (m) => {
        const hotState = await redisClient.hgetall(RedisKeys.matchState(m.id));

        const status = hotState?.status ? (hotState.status as MatchStatus) : m.status;
        const minute = hotState?.minute ? parseInt(hotState.minute, 10) : m.minute;
        const homeScore = hotState?.homeScore ? parseInt(hotState.homeScore, 10) : m.homeScore;
        const awayScore = hotState?.awayScore ? parseInt(hotState.awayScore, 10) : m.awayScore;

        return {
          id: m.id,
          status,
          minute,
          homeTeam: {
            id: m.homeTeam.id,
            name: m.homeTeam.name,
            shortCode: m.homeTeam.shortCode,
            crestUrl: m.homeTeam.crestUrl,
          },
          awayTeam: {
            id: m.awayTeam.id,
            name: m.awayTeam.name,
            shortCode: m.awayTeam.shortCode,
            crestUrl: m.awayTeam.crestUrl,
          },
          homeScore,
          awayScore,
        };
      }),
    );
  }

  async findOne(id: string): Promise<MatchDetailResponseDto> {
    const match = await this.prisma.match.findUnique({
      where: { id },
      include: {
        homeTeam: true,
        awayTeam: true,
        events: {
          orderBy: { minute: 'asc' },
        },
        stats: true,
      },
    });

    if (!match) {
      throw new NotFoundException(`Match with ID '${id}' not found`);
    }

    const redisClient = this.redis.getClient();
    const hotState = await redisClient.hgetall(RedisKeys.matchState(match.id));

    const status = hotState?.status ? (hotState.status as MatchStatus) : match.status;
    const minute = hotState?.minute ? parseInt(hotState.minute, 10) : match.minute;
    const homeScore = hotState?.homeScore ? parseInt(hotState.homeScore, 10) : match.homeScore;
    const awayScore = hotState?.awayScore ? parseInt(hotState.awayScore, 10) : match.awayScore;

    return {
      id: match.id,
      status,
      minute,
      homeTeam: {
        id: match.homeTeam.id,
        name: match.homeTeam.name,
        shortCode: match.homeTeam.shortCode,
        crestUrl: match.homeTeam.crestUrl,
      },
      awayTeam: {
        id: match.awayTeam.id,
        name: match.awayTeam.name,
        shortCode: match.awayTeam.shortCode,
        crestUrl: match.awayTeam.crestUrl,
      },
      homeScore,
      awayScore,
      events: match.events.map((e) => ({
        id: e.id,
        type: e.type,
        minute: e.minute,
        teamId: e.teamId,
        playerName: e.playerName,
        detail: e.detail,
        createdAt: e.createdAt,
      })),
      stats: match.stats
        ? {
            possessionHome: match.stats.possessionHome,
            possessionAway: match.stats.possessionAway,
            shotsHome: match.stats.shotsHome,
            shotsAway: match.stats.shotsAway,
            shotsOnTargetHome: match.stats.shotsOnTargetHome,
            shotsOnTargetAway: match.stats.shotsOnTargetAway,
            cornersHome: match.stats.cornersHome,
            cornersAway: match.stats.cornersAway,
            foulsHome: match.stats.foulsHome,
            foulsAway: match.stats.foulsAway,
          }
        : undefined,
    };
  }
}
