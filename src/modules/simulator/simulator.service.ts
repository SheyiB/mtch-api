import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { EventsService } from '../events/events.service';
import { generateMatchSchedule, ScheduledEvent } from './schedule-generator';
import { randInt, getRandomPlayer, SIMULATOR_CONFIG } from './distributions';
import { EventType, MatchStatus } from '@prisma/client';

interface LiveMatchState {
  matchId: string;
  homeTeamId: string;
  awayTeamId: string;
  homeShortCode?: string;
  awayShortCode?: string;
  status: MatchStatus;
  minute: number;
  homeScore: number;
  awayScore: number;
  schedule: Map<number, ScheduledEvent[]>;
  nextFoulMinute: number;
  nextShotMinute: number;
  halfTimeTicks: number;
  stats: {
    possessionHome: number;
    possessionAway: number;
    shotsHome: number;
    shotsAway: number;
    shotsOnTargetHome: number;
    shotsOnTargetAway: number;
    cornersHome: number;
    cornersAway: number;
    foulsHome: number;
    foulsAway: number;
  };
}

@Injectable()
export class SimulatorService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SimulatorService.name);
  private tickTimer: NodeJS.Timeout | null = null;
  private matchesState = new Map<string, LiveMatchState>();

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly eventsService: EventsService,
  ) {}

  async onModuleInit() {
    await this.initializeMatches();
    this.startTickLoop();
  }

  onModuleDestroy() {
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  private async initializeMatches() {
    const concurrentLimit = parseInt(this.configService.get('CONCURRENT_MATCHES') || '4', 10);
    const matches = await this.prisma.match.findMany({
      take: concurrentLimit,
      include: {
        homeTeam: true,
        awayTeam: true,
        stats: true,
      },
      orderBy: { createdAt: 'asc' },
    });

    for (const match of matches) {
      const schedule = generateMatchSchedule(
        match.homeTeamId,
        match.awayTeamId,
        match.homeTeam.shortCode,
        match.awayTeam.shortCode,
      );

      const initialStats = match.stats || {
        possessionHome: 50,
        possessionAway: 50,
        shotsHome: 0,
        shotsAway: 0,
        shotsOnTargetHome: 0,
        shotsOnTargetAway: 0,
        cornersHome: 0,
        cornersAway: 0,
        foulsHome: 0,
        foulsAway: 0,
      };

      this.matchesState.set(match.id, {
        matchId: match.id,
        homeTeamId: match.homeTeamId,
        awayTeamId: match.awayTeamId,
        homeShortCode: match.homeTeam.shortCode,
        awayShortCode: match.awayTeam.shortCode,
        status: match.status,
        minute: match.minute,
        homeScore: match.homeScore,
        awayScore: match.awayScore,
        schedule,
        nextFoulMinute: 1 + randInt(SIMULATOR_CONFIG.FOUL_INTERVAL_MIN, SIMULATOR_CONFIG.FOUL_INTERVAL_MAX),
        nextShotMinute: 1 + randInt(SIMULATOR_CONFIG.SHOT_INTERVAL_MIN, SIMULATOR_CONFIG.SHOT_INTERVAL_MAX),
        halfTimeTicks: 0,
        stats: {
          possessionHome: initialStats.possessionHome,
          possessionAway: initialStats.possessionAway,
          shotsHome: initialStats.shotsHome,
          shotsAway: initialStats.shotsAway,
          shotsOnTargetHome: initialStats.shotsOnTargetHome,
          shotsOnTargetAway: initialStats.shotsOnTargetAway,
          cornersHome: initialStats.cornersHome,
          cornersAway: initialStats.cornersAway,
          foulsHome: initialStats.foulsHome,
          foulsAway: initialStats.foulsAway,
        },
      });
    }

    this.logger.log(`Initialized ${this.matchesState.size} concurrent matches for simulation.`);
  }

  private startTickLoop() {
    const intervalMs = parseInt(this.configService.get('TICK_INTERVAL_MS') || '1000', 10);
    this.tickTimer = setInterval(() => {
      this.processTick().catch((err) => {
        this.logger.error(`Error in simulation tick: ${err.message}`, err.stack);
      });
    }, intervalMs);
    this.logger.log(`Simulator tick loop started with interval ${intervalMs}ms.`);
  }

  private async processTick() {
    const minuteRatio = parseInt(this.configService.get('MATCH_MINUTE_RATIO') || '1', 10);

    for (const [matchId, state] of this.matchesState.entries()) {
      if (state.status === MatchStatus.FULL_TIME) {
        continue;
      }

      if (state.status === MatchStatus.NOT_STARTED) {
        state.status = MatchStatus.FIRST_HALF;
        state.minute = 1;
        await this.eventsService.recordAndBroadcast(matchId, {
          type: EventType.KICKOFF,
          minute: 1,
          status: MatchStatus.FIRST_HALF,
          homeScore: state.homeScore,
          awayScore: state.awayScore,
          stats: state.stats,
        });
        continue;
      }

      if (state.status === MatchStatus.FIRST_HALF) {
        state.minute += minuteRatio;
        if (state.minute >= 45) {
          state.minute = 45;
          state.status = MatchStatus.HALF_TIME;
          await this.eventsService.recordAndBroadcast(matchId, {
            type: EventType.HALF_TIME_WHISTLE,
            minute: 45,
            status: MatchStatus.HALF_TIME,
            homeScore: state.homeScore,
            awayScore: state.awayScore,
            stats: state.stats,
          });
        } else {
          await this.processActiveMinute(state);
        }
        continue;
      }

      if (state.status === MatchStatus.HALF_TIME) {
        state.halfTimeTicks += 1;
        // Half-time lasts for 5 ticks
        if (state.halfTimeTicks >= 5) {
          state.status = MatchStatus.SECOND_HALF;
          state.minute = 46;
          state.nextFoulMinute = 46 + randInt(SIMULATOR_CONFIG.FOUL_INTERVAL_MIN, SIMULATOR_CONFIG.FOUL_INTERVAL_MAX);
          state.nextShotMinute = 46 + randInt(SIMULATOR_CONFIG.SHOT_INTERVAL_MIN, SIMULATOR_CONFIG.SHOT_INTERVAL_MAX);
          await this.eventsService.recordAndBroadcast(matchId, {
            type: EventType.KICKOFF,
            minute: 46,
            status: MatchStatus.SECOND_HALF,
            homeScore: state.homeScore,
            awayScore: state.awayScore,
            stats: state.stats,
          });
        }
        continue;
      }

      if (state.status === MatchStatus.SECOND_HALF) {
        state.minute += minuteRatio;
        if (state.minute >= 90) {
          state.minute = 90;
          state.status = MatchStatus.FULL_TIME;
          await this.eventsService.recordAndBroadcast(matchId, {
            type: EventType.FULL_TIME_WHISTLE,
            minute: 90,
            status: MatchStatus.FULL_TIME,
            homeScore: state.homeScore,
            awayScore: state.awayScore,
            stats: state.stats,
          });
        } else {
          await this.processActiveMinute(state);
        }
        continue;
      }
    }
  }

  private async processActiveMinute(state: LiveMatchState) {
    const { matchId, minute, schedule } = state;

    // 1. Process pre-scheduled events (Goals, Cards, Subs)
    const scheduled = schedule.get(minute);
    if (scheduled && scheduled.length > 0) {
      for (const event of scheduled) {
        if (event.type === EventType.GOAL) {
          if (event.teamId === state.homeTeamId) {
            state.homeScore += 1;
          } else {
            state.awayScore += 1;
          }
        }
        await this.eventsService.recordAndBroadcast(matchId, {
          type: event.type,
          minute,
          teamId: event.teamId,
          playerName: event.playerName,
          detail: event.detail,
          homeScore: state.homeScore,
          awayScore: state.awayScore,
          stats: state.stats,
        });
      }
    }

    // 2. Process dynamic fouls
    if (minute >= state.nextFoulMinute) {
      const isHome = Math.random() < 0.5;
      const teamId = isHome ? state.homeTeamId : state.awayTeamId;
      const shortCode = isHome ? state.homeShortCode : state.awayShortCode;

      if (isHome) state.stats.foulsHome += 1;
      else state.stats.foulsAway += 1;

      state.nextFoulMinute = minute + randInt(SIMULATOR_CONFIG.FOUL_INTERVAL_MIN, SIMULATOR_CONFIG.FOUL_INTERVAL_MAX);

      await this.eventsService.recordAndBroadcast(matchId, {
        type: EventType.FOUL,
        minute,
        teamId,
        playerName: getRandomPlayer(shortCode),
        stats: state.stats,
      });
    }

    // 3. Process dynamic shots
    if (minute >= state.nextShotMinute) {
      const isHome = Math.random() < 0.5;
      const teamId = isHome ? state.homeTeamId : state.awayTeamId;
      const shortCode = isHome ? state.homeShortCode : state.awayShortCode;

      const isOnTarget = Math.random() < 0.45;
      if (isHome) {
        state.stats.shotsHome += 1;
        if (isOnTarget) state.stats.shotsOnTargetHome += 1;
      } else {
        state.stats.shotsAway += 1;
        if (isOnTarget) state.stats.shotsOnTargetAway += 1;
      }

      // Slightly adjust possession
      const delta = randInt(-2, 2);
      state.stats.possessionHome = Math.min(70, Math.max(30, state.stats.possessionHome + delta));
      state.stats.possessionAway = 100 - state.stats.possessionHome;

      state.nextShotMinute = minute + randInt(SIMULATOR_CONFIG.SHOT_INTERVAL_MIN, SIMULATOR_CONFIG.SHOT_INTERVAL_MAX);

      await this.eventsService.recordAndBroadcast(matchId, {
        type: EventType.SHOT,
        minute,
        teamId,
        playerName: getRandomPlayer(shortCode),
        detail: { isOnTarget, result: isOnTarget ? 'Saved by Goalkeeper' : 'Missed High' },
        stats: state.stats,
      });
    }
  }
}
