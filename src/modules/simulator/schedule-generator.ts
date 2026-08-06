import { EventType } from '@prisma/client';
import {
  SIMULATOR_CONFIG,
  poissonRandom,
  randInt,
  getRandomPlayer,
} from './distributions';

export interface ScheduledEvent {
  type: EventType;
  teamId: string;
  playerName: string;
  detail?: any;
}

export function generateMatchSchedule(
  homeTeamId: string,
  awayTeamId: string,
  homeShortCode?: string,
  awayShortCode?: string,
): Map<number, ScheduledEvent[]> {
  const schedule = new Map<number, ScheduledEvent[]>();

  const addEvent = (minute: number, event: ScheduledEvent) => {
    // Avoid minute 0 and 45 exact whistle points if possible
    const safeMinute = minute === 45 ? 44 : minute === 0 ? 1 : minute;
    if (!schedule.has(safeMinute)) {
      schedule.set(safeMinute, []);
    }
    schedule.get(safeMinute)!.push(event);
  };

  // 1. Goals
  const goalCount = poissonRandom(SIMULATOR_CONFIG.POISSON_GOALS_LAMBDA);
  for (let i = 0; i < goalCount; i++) {
    const isHome = Math.random() < 0.5;
    const teamId = isHome ? homeTeamId : awayTeamId;
    const shortCode = isHome ? homeShortCode : awayShortCode;
    const minute = randInt(2, 89);
    addEvent(minute, {
      type: EventType.GOAL,
      teamId,
      playerName: getRandomPlayer(shortCode),
      detail: { assist: getRandomPlayer(shortCode) },
    });
  }

  // 2. Yellow Cards
  const yellowCount = poissonRandom(SIMULATOR_CONFIG.POISSON_YELLOW_LAMBDA);
  for (let i = 0; i < yellowCount; i++) {
    const isHome = Math.random() < 0.5;
    const teamId = isHome ? homeTeamId : awayTeamId;
    const shortCode = isHome ? homeShortCode : awayShortCode;
    const minute = randInt(5, 88);
    addEvent(minute, {
      type: EventType.YELLOW_CARD,
      teamId,
      playerName: getRandomPlayer(shortCode),
      detail: { reason: 'Unsporting Behavior' },
    });
  }

  // 3. Red Card (8% chance of max 1)
  if (Math.random() < SIMULATOR_CONFIG.RED_CARD_PROBABILITY) {
    const isHome = Math.random() < 0.5;
    const teamId = isHome ? homeTeamId : awayTeamId;
    const shortCode = isHome ? homeShortCode : awayShortCode;
    const minute = randInt(20, 85);
    addEvent(minute, {
      type: EventType.RED_CARD,
      teamId,
      playerName: getRandomPlayer(shortCode),
      detail: { reason: 'Serious Foul Play' },
    });
  }

  // 4. Substitutions (3-5 per team between 60' and 90')
  const homeSubs = randInt(SIMULATOR_CONFIG.SUBS_PER_TEAM_MIN, SIMULATOR_CONFIG.SUBS_PER_TEAM_MAX);
  for (let i = 0; i < homeSubs; i++) {
    const minute = randInt(60, 88);
    addEvent(minute, {
      type: EventType.SUBSTITUTION,
      teamId: homeTeamId,
      playerName: getRandomPlayer(homeShortCode),
      detail: { playerOff: getRandomPlayer(homeShortCode) },
    });
  }

  const awaySubs = randInt(SIMULATOR_CONFIG.SUBS_PER_TEAM_MIN, SIMULATOR_CONFIG.SUBS_PER_TEAM_MAX);
  for (let i = 0; i < awaySubs; i++) {
    const minute = randInt(60, 88);
    addEvent(minute, {
      type: EventType.SUBSTITUTION,
      teamId: awayTeamId,
      playerName: getRandomPlayer(awayShortCode),
      detail: { playerOff: getRandomPlayer(awayShortCode) },
    });
  }

  return schedule;
}
