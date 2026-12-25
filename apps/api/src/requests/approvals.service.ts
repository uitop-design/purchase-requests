import { Injectable } from '@nestjs/common';
import type { ApprovalStage } from '@prisma/client';
import {
  canSignStage,
  type DecisionInput,
  type RequestStatus,
  STAGE_LABELS,
} from '@purchase-requests/shared';
import { now } from '../common/clock';
import type { Actor } from '../common/current-user';
import { conflict, forbidden } from '../common/errors';
import { type DepartmentUsage, LimitsService } from '../limits/limits.service';
import { PrismaService } from '../prisma/prisma.service';
import { RequestsService } from './requests.service';
import {
  type RequestDetail,
  type RequestSummary,
  summaryInclude,
  toSummary,
} from './requests.views';

export interface ApprovalsOverview {
  waiting: (RequestSummary & {
    justification: string;
    /** Department limit the request is already reserved in. */
    usage: Pick<DepartmentUsage, 'limit' | 'spent' | 'reserved' | 'available' | 'health'> | null;
  })[];
  decided: {
    stepId: string;
    stage: ApprovalStage;
    decision: 'APPROVED' | 'REJECTED' | 'RETURNED';
    decidedAt: string;
    comment: string;
    request: { id: string; number: string; title: string; total: number; status: RequestStatus };
  }[];
}

const RECENT_DECISIONS = 8;

@Injectable()
export class ApprovalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requests: RequestsService,
    private readonly limits: LimitsService,
  ) {}

  /** Requests whose current step the actor can sign, longest waiting first. */
  async overview(actor: Actor): Promise<ApprovalsOverview> {
    const [pending, decided] = await Promise.all([
      this.prisma.purchaseRequest.findMany({
        where: { status: 'PENDING' },
        include: summaryInclude,
        orderBy: { submittedAt: 'asc' },
      }),
      this.prisma.approvalStep.findMany({
        where: { decidedById: actor.id },
        include: {
          request: { select: { id: true, number: true, title: true, total: true, status: true } },
        },
        orderBy: { decidedAt: 'desc' },
        take: RECENT_DECISIONS,
      }),
    ]);

    const mine = pending.filter((row) => {
      const step = row.steps[0];
      const signing = { requesterId: row.requesterId, managerId: row.department.managerId };
      return step !== undefined && canSignStage(step.stage, actor, signing);
    });

    const quarters = [...new Set(mine.flatMap((row) => row.quarter ?? []))];
    const limits = await Promise.all(quarters.map((quarter) => this.limits.forQuarter(quarter)));

    return {
      waiting: mine.map((row) => {
        const usage = limits
          .find((item) => item.quarter === row.quarter)
          ?.departments.find((item) => item.department.id === row.departmentId);
        return {
          ...toSummary(row),
          justification: row.justification,
          usage: usage
            ? {
                limit: usage.limit,
                spent: usage.spent,
                reserved: usage.reserved,
                available: usage.available,
                health: usage.health,
              }
            : null,
        };
      }),
      decided: decided.flatMap((step) =>
        step.decidedAt && step.status !== 'WAITING' && step.status !== 'SKIPPED'
          ? [
              {
                stepId: step.id,
                stage: step.stage,
                decision: step.status,
                decidedAt: step.decidedAt.toISOString(),
                comment: step.comment,
                request: step.request,
              },
            ]
          : [],
      ),
    };
  }

  async decide(id: string, input: DecisionInput, actor: Actor): Promise<RequestDetail> {
    await this.prisma.$transaction(async (tx) => {
      const request = await this.requests.lock(tx, id);
      if (request.status !== 'PENDING') {
        throw conflict('invalid_status', 'This request is not waiting for approval');
      }
      const waiting = await tx.approvalStep.findMany({
        where: { requestId: id, round: request.round, status: 'WAITING' },
        orderBy: { position: 'asc' },
      });
      const [step, ...later] = waiting;
      if (!step) throw conflict('invalid_status', 'This request has no open approval step');

      if (request.requesterId === actor.id) throw forbidden('You cannot sign your own request');
      const signing = { requesterId: request.requesterId, managerId: request.department.managerId };
      if (!canSignStage(step.stage, actor, signing)) {
        throw forbidden(`This step has to be signed by: ${STAGE_LABELS[step.stage]}`);
      }

      const { decision, comment } = input;
      const decidedAt = now();
      const outcome = { APPROVE: 'APPROVED', REJECT: 'REJECTED', RETURN: 'RETURNED' } as const;
      await tx.approvalStep.update({
        where: { id: step.id },
        data: { status: outcome[decision], decidedById: actor.id, decidedAt, comment },
      });

      if (decision === 'APPROVE') {
        const detail = [STAGE_LABELS[step.stage], comment].filter(Boolean).join(': ');
        await this.requests.log(tx, id, actor, 'STEP_APPROVED', detail);
        if (later.length > 0) return;
        await tx.purchaseRequest.update({
          where: { id },
          data: { status: 'APPROVED', approvedAt: decidedAt },
        });
        return;
      }

      await tx.approvalStep.updateMany({
        where: { id: { in: later.map((item) => item.id) } },
        data: { status: 'SKIPPED' },
      });
      await tx.purchaseRequest.update({ where: { id }, data: { status: outcome[decision] } });
      await this.requests.log(tx, id, actor, outcome[decision], comment);
    });
    return this.requests.get(id, actor);
  }
}
