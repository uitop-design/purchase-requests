import { Body, Controller, Get, Param, Put, Query } from '@nestjs/common';
import {
  type QuarterQuery,
  quarterQuerySchema,
  type SaveLimitInput,
  saveLimitSchema,
} from '@purchase-requests/shared';
import { currentQuarter } from '../common/clock';
import { type Actor, CurrentUser } from '../common/current-user';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { type DepartmentUsage, LimitsService, type QuarterLimits } from './limits.service';

@Controller('limits')
export class LimitsController {
  constructor(private readonly limits: LimitsService) {}

  @Get()
  list(
    @Query(new ZodValidationPipe(quarterQuerySchema)) query: QuarterQuery,
  ): Promise<QuarterLimits> {
    return this.limits.forQuarter(query.quarter ?? currentQuarter());
  }

  @Put(':departmentId')
  save(
    @Param('departmentId') departmentId: string,
    @Body(new ZodValidationPipe(saveLimitSchema)) body: SaveLimitInput,
    @CurrentUser() actor: Actor,
  ): Promise<DepartmentUsage> {
    return this.limits.save(departmentId, body, actor);
  }
}
