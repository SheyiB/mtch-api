import { ApiProperty } from '@nestjs/swagger';
import { MatchStatus } from '@prisma/client';

export class TeamDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  shortCode: string;

  @ApiProperty({ nullable: true })
  crestUrl?: string;
}

export class MatchResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ enum: MatchStatus })
  status: MatchStatus;

  @ApiProperty()
  minute: number;

  @ApiProperty({ type: () => TeamDto })
  homeTeam: TeamDto;

  @ApiProperty({ type: () => TeamDto })
  awayTeam: TeamDto;

  @ApiProperty()
  homeScore: number;

  @ApiProperty()
  awayScore: number;
}
