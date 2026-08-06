import { Module } from '@nestjs/common';
import { AppGateway } from './app.gateway';
import { ChatModule } from '../chat/chat.module';

@Module({
  imports: [ChatModule],
  providers: [AppGateway],
  exports: [AppGateway],
})
export class RealtimeModule {}
