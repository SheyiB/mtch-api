import { Test, TestingModule } from '@nestjs/testing';
import { EventsService } from './events.service';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { RedisService } from '../../infra/redis/redis.service';
import { EventType, MatchStatus } from '@prisma/client';

describe('EventsService', () => {
  let service: EventsService;
  let prismaMock: any;
  let redisClientMock: any;
  let redisMock: any;

  beforeEach(async () => {
    prismaMock = {
      matchEvent: {
        create: jest.fn().mockResolvedValue({
          id: 'ev-1',
          matchId: 'm-1',
          type: EventType.GOAL,
          minute: 10,
          teamId: 't-1',
          playerName: 'Bukayo Saka',
          detail: null,
          createdAt: new Date(),
        }),
      },
      match: {
        update: jest.fn().mockResolvedValue({
          id: 'm-1',
          status: MatchStatus.FIRST_HALF,
          minute: 10,
          homeScore: 1,
          awayScore: 0,
        }),
      },
      matchStat: {
        upsert: jest.fn(),
      },
    };

    redisClientMock = {
      hset: jest.fn().mockResolvedValue(1),
      publish: jest.fn().mockResolvedValue(1),
    };

    redisMock = {
      getClient: () => redisClientMock,
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EventsService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: RedisService, useValue: redisMock },
      ],
    }).compile();

    service = module.get<EventsService>(EventsService);
  });

  it('should record match event in DB, update Redis hot-state, and publish to Redis Pub/Sub', async () => {
    const result = await service.recordAndBroadcast('m-1', {
      type: EventType.GOAL,
      minute: 10,
      teamId: 't-1',
      playerName: 'Bukayo Saka',
      homeScore: 1,
      awayScore: 0,
      status: MatchStatus.FIRST_HALF,
    });

    expect(prismaMock.matchEvent.create).toHaveBeenCalled();
    expect(prismaMock.match.update).toHaveBeenCalledWith({
      where: { id: 'm-1' },
      data: { minute: 10, status: MatchStatus.FIRST_HALF, homeScore: 1, awayScore: 0 },
    });
    expect(redisClientMock.hset).toHaveBeenCalledWith('match:m-1:state', {
      status: MatchStatus.FIRST_HALF,
      minute: '10',
      homeScore: '1',
      awayScore: '0',
    });
    expect(redisClientMock.publish).toHaveBeenCalledWith('match:m-1:events', expect.any(String));

    expect(result.matchId).toBe('m-1');
    expect(result.event.type).toBe(EventType.GOAL);
  });
});
