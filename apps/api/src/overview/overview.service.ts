import { Injectable } from '@nestjs/common';
import type { EventType } from '@prisma/client';
import { type ApprovalStage, STAGE_LABELS } from '@purchase-requests/shared';
import { currentQuarter, localDate, now, toDbDate, todayIso } from '../common/clock';
import { LimitsService, type QuarterLimits } from '../limits/limits.service';
import { PrismaService } from '../prisma/prisma.service';

const CHART_MONTHS = 6;
const RECENT_EVENTS = 6;

export interface Overview {
  limits: QuarterLimits;
  pipeline: {
    pending: { count: number; value: number };
    toOrder: { count: number; value: number };
    /** Orders sent to suppliers and not completed. */
    inDelivery: { count: number; overdue: number };
    /** Average days from submission to final approval, for requests approved in the last 90 days. */
    approvalDays: number | null;
  };
  waitingByStage: { stage: ApprovalStage; label: string; count: number; value: number }[];
  /** Approved and received value per calendar month, oldest first. */
  months: { month: string; approved: number; received: number }[];
  recent: {
    id: string;
    type: EventType;
    actor: string;
    createdAt: string;
    request: { id: string; number: string; title: string };
  }[];
}

@Injectable()
export class OverviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly limits: LimitsService,
  ) {}

  async get(): Promise<Overview> {
    const today = now();
    const chartStart = new Date(today.getFullYear(), today.getMonth() - CHART_MONTHS + 1, 1);
    const [limits, active, overdue, approved, receipts, recent] = await Promise.all([
      this.limits.forQuarter(currentQuarter()),
      this.prisma.purchaseRequest.findMany({
        where: { status: { in: ['PENDING', 'APPROVED', 'ORDERED'] } },
        select: {
          status: true,
          total: true,
          steps: { where: { status: 'WAITING' }, orderBy: { position: 'asc' }, take: 1 },
        },
      }),
      this.prisma.purchaseOrder.count({
        where: { request: { status: 'ORDERED' }, expectedDate: { lt: toDbDate(todayIso()) } },
      }),
      this.prisma.purchaseRequest.findMany({
        where: { approvedAt: { gte: chartStart } },
        select: { total: true, submittedAt: true, approvedAt: true },
      }),
      this.prisma.receipt.findMany({
        where: { receivedAt: { gte: chartStart } },
        select: {
          receivedAt: true,
          lines: { select: { quantity: true, item: { select: { unitPrice: true } } } },
        },
      }),
      this.prisma.requestEvent.findMany({
        // Drafts are private, so notes on them stay out of the shared feed.
        where: { type: { notIn: ['CREATED', 'EDITED'] }, request: { status: { not: 'DRAFT' } } },
        include: {
          actor: { select: { name: true } },
          request: { select: { id: true, number: true, title: true } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: RECENT_EVENTS,
      }),
    ]);

    const tally = (rows: { total: number }[]) => ({
      count: rows.length,
      value: rows.reduce((sum, row) => sum + row.total, 0),
    });
    const pending = active.filter((row) => row.status === 'PENDING');

    const months = Array.from({ length: CHART_MONTHS }, (_, index) => {
      const first = new Date(chartStart.getFullYear(), chartStart.getMonth() + index, 1);
      return { month: localDate(first).slice(0, 7), approved: 0, received: 0 };
    });
    const bucket = (moment: Date) =>
      months.find((item) => item.month === localDate(moment).slice(0, 7));

    const durations: number[] = [];
    const recentLimit = today.getTime() - 90 * 86_400_000;
    for (const row of approved) {
      if (!row.approvedAt) continue;
      const month = bucket(row.approvedAt);
      if (month) month.approved += row.total;
      if (row.submittedAt && row.approvedAt.getTime() >= recentLimit) {
        durations.push((row.approvedAt.getTime() - row.submittedAt.getTime()) / 86_400_000);
      }
    }
    for (const receipt of receipts) {
      const month = bucket(receipt.receivedAt);
      if (!month) continue;
      for (const line of receipt.lines) month.received += line.quantity * line.item.unitPrice;
    }

    return {
      limits,
      pipeline: {
        pending: tally(pending),
        toOrder: tally(active.filter((row) => row.status === 'APPROVED')),
        inDelivery: { count: active.filter((row) => row.status === 'ORDERED').length, overdue },
        approvalDays: durations.length
          ? durations.reduce((sum, days) => sum + days, 0) / durations.length
          : null,
      },
      waitingByStage: (Object.keys(STAGE_LABELS) as ApprovalStage[]).map((stage) => ({
        stage,
        label: STAGE_LABELS[stage],
        ...tally(pending.filter((row) => row.steps[0]?.stage === stage)),
      })),
      months,
      recent: recent.map((event) => ({
        id: event.id,
        type: event.type,
        actor: event.actor.name,
        createdAt: event.createdAt.toISOString(),
        request: event.request,
      })),
    };
  }
}
