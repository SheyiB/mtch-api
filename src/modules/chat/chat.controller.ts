import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { ChatService } from './chat.service';

@ApiTags('Chat')
@Controller('api/matches')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Get(':id/chat/presence')
  @ApiOperation({ summary: 'Get active chat presence count and user list' })
  @ApiResponse({ status: 200, description: 'Presence information from Redis' })
  @ApiResponse({ status: 400, description: 'INVALID_PAYLOAD - Invalid UUID format' })
  async getPresence(@Param('id', new ParseUUIDPipe({ version: '4' })) matchId: string) {
    return this.chatService.getPresence(matchId);
  }
}
