import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { type DecisionInput, decisionSchema } from '@purchase-requests/shared';
import { type Actor, CurrentUser } from '../common/current-user';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { type ApprovalsOverview, ApprovalsService } from './approvals.service';
import type { RequestDetail } from './requests.views';

@Controller()
export class ApprovalsController {
  constructor(private readonly approvals: ApprovalsService) {}

  @Get('approvals')
  overview(@CurrentUser() actor: Actor): Promise<ApprovalsOverview> {
    return this.approvals.overview(actor);
  }

  @Post('requests/:id/decision')
  @HttpCode(200)
  decide(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(decisionSchema)) body: DecisionInput,
    @CurrentUser() actor: Actor,
  ): Promise<RequestDetail> {
    return this.approvals.decide(id, body, actor);
  }
}
