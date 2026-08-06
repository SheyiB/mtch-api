import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { MatchesService } from './matches.service';
import { MatchResponseDto } from './dto/match-response.dto';
import { MatchDetailResponseDto } from './dto/match-detail-response.dto';

@ApiTags('Matches')
@Controller('api/matches')
export class MatchesController {
  constructor(private readonly matchesService: MatchesService) {}

  @Get()
  @ApiOperation({ summary: 'List all matches with hot-state overlay' })
  @ApiResponse({ status: 200, type: [MatchResponseDto] })
  async getMatches(): Promise<MatchResponseDto[]> {
    return this.matchesService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get detailed information for a single match' })
  @ApiResponse({ status: 200, type: MatchDetailResponseDto })
  @ApiResponse({ status: 400, description: 'INVALID_PAYLOAD - Invalid UUID format' })
  @ApiResponse({ status: 404, description: 'MATCH_NOT_FOUND - Match not found' })
  async getMatchDetail(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<MatchDetailResponseDto> {
    return this.matchesService.findOne(id);
  }
}
