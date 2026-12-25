import { Module } from '@nestjs/common';
import { LimitsModule } from '../limits/limits.module';
import { ApprovalsController } from './approvals.controller';
import { ApprovalsService } from './approvals.service';
import { RequestsController } from './requests.controller';
import { RequestsService } from './requests.service';

@Module({
  imports: [LimitsModule],
  controllers: [RequestsController, ApprovalsController],
  providers: [RequestsService, ApprovalsService],
  exports: [RequestsService],
})
export class RequestsModule {}
