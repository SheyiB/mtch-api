import { Module } from '@nestjs/common';
import { SimulatorService } from './simulator.service';
import { EventsModule } from '../events/events.module';

@Module({
  imports: [EventsModule],
  providers: [SimulatorService],
  exports: [SimulatorService],
})
export class SimulatorModule {}
