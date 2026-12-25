import { Module } from '@nestjs/common';
import { LimitsModule } from '../limits/limits.module';
import { OverviewController } from './overview.controller';
import { OverviewService } from './overview.service';

@Module({
  imports: [LimitsModule],
  controllers: [OverviewController],
  providers: [OverviewService],
})
export class OverviewModule {}
