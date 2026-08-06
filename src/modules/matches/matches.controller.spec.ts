import { Test, TestingModule } from '@nestjs/testing';
import { MatchesController } from './matches.controller';
import { MatchesService } from './matches.service';
import { MatchStatus } from '@prisma/client';
import { NotFoundException } from '@nestjs/common';

describe('MatchesController', () => {
  let controller: MatchesController;
  let matchesService: jest.Mocked<MatchesService>;

  beforeEach(async () => {
    const mockService = {
      findAll: jest.fn(),
      findOne: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [MatchesController],
      providers: [
        {
          provide: MatchesService,
          useValue: mockService,
        },
      ],
    }).compile();

    controller = module.get<MatchesController>(MatchesController);
    matchesService = module.get(MatchesService);
  });

  it('should return a list of matches', async () => {
    const mockMatches = [
      {
        id: '123e4567-e89b-12d3-a456-426614174000',
        status: MatchStatus.FIRST_HALF,
        minute: 23,
        homeTeam: { id: 't1', name: 'Arsenal', shortCode: 'ARS' },
        awayTeam: { id: 't2', name: 'Chelsea', shortCode: 'CHE' },
        homeScore: 1,
        awayScore: 0,
      },
    ];

    matchesService.findAll.mockResolvedValue(mockMatches);

    const result = await controller.getMatches();
    expect(result).toEqual(mockMatches);
    expect(matchesService.findAll).toHaveBeenCalled();
  });

  it('should return a single match detail', async () => {
    const mockDetail = {
      id: '123e4567-e89b-12d3-a456-426614174000',
      status: MatchStatus.FIRST_HALF,
      minute: 23,
      homeTeam: { id: 't1', name: 'Arsenal', shortCode: 'ARS' },
      awayTeam: { id: 't2', name: 'Chelsea', shortCode: 'CHE' },
      homeScore: 1,
      awayScore: 0,
      events: [],
      stats: { possessionHome: 50, possessionAway: 50, shotsHome: 0, shotsAway: 0, shotsOnTargetHome: 0, shotsOnTargetAway: 0, cornersHome: 0, cornersAway: 0, foulsHome: 0, foulsAway: 0 },
    };

    matchesService.findOne.mockResolvedValue(mockDetail);

    const result = await controller.getMatchDetail('123e4567-e89b-12d3-a456-426614174000');
    expect(result).toEqual(mockDetail);
    expect(matchesService.findOne).toHaveBeenCalledWith('123e4567-e89b-12d3-a456-426614174000');
  });
});
