import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  type Commitment,
  commitmentOf,
  type LimitUsage,
  limitUsage,
  type SaveLimitInput,
} from '@purchase-requests/shared';
import type { Actor } from '../common/current-user';
import { forbidden, notFound } from '../common/errors';
import { PrismaService } from '../prisma/prisma.service';

export interface DepartmentUsage extends LimitUsage {
  department: { id: string; name: string };
  managerName: string | null;
  openRequests: number;
}

export interface QuarterLimits {
  quarter: string;
  total: LimitUsage;
  departments: DepartmentUsage[];
}

@Injectable()
export class LimitsService {
  constructor(private readonly prisma: PrismaService) {}

  async forQuarter(quarter: string): Promise<QuarterLimits> {
    const departments = await this.usage(this.prisma, quarter);
    const sum = (pick: (item: DepartmentUsage) => number) =>
      departments.reduce((total, item) => total + pick(item), 0);
    return {
      quarter,
      total: limitUsage(
        sum((item) => item.limit),
        { spent: sum((item) => item.spent), reserved: sum((item) => item.reserved) },
      ),
      departments,
    };
  }

  /** One department's position; pass the transaction client when the answer decides a write. */
  async forDepartment(
    client: Prisma.TransactionClient,
    departmentId: string,
    quarter: string,
  ): Promise<DepartmentUsage> {
    const [usage] = await this.usage(client, quarter, departmentId);
    if (!usage) throw notFound('Department');
    return usage;
  }

  async save(departmentId: string, input: SaveLimitInput, actor: Actor): Promise<DepartmentUsage> {
    if (actor.role !== 'FINANCE' && actor.role !== 'DIRECTOR') {
      throw forbidden('Only finance and directors can change limits');
    }
    const { quarter, amount } = input;
    await this.forDepartment(this.prisma, departmentId, quarter);
    await this.prisma.departmentLimit.upsert({
      where: { departmentId_quarter: { departmentId, quarter } },
      create: { departmentId, quarter, amount },
      update: { amount },
    });
    return this.forDepartment(this.prisma, departmentId, quarter);
  }

  private async usage(
    client: Prisma.TransactionClient,
    quarter: string,
    departmentId?: string,
  ): Promise<DepartmentUsage[]> {
    const departments = await client.department.findMany({
      where: { id: departmentId },
      select: {
        id: true,
        name: true,
        manager: { select: { name: true } },
        limits: { where: { quarter }, select: { amount: true } },
        requests: {
          where: { quarter },
          select: {
            status: true,
            total: true,
            items: { select: { unitPrice: true, receiptLines: { select: { quantity: true } } } },
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    return departments.map((department) => {
      const commitment: Commitment = { spent: 0, reserved: 0 };
      let openRequests = 0;
      for (const request of department.requests) {
        const received = request.items.reduce(
          (sum, item) =>
            sum + item.unitPrice * item.receiptLines.reduce((qty, line) => qty + line.quantity, 0),
          0,
        );
        const { spent, reserved } = commitmentOf(request.status, request.total, received);
        commitment.spent += spent;
        commitment.reserved += reserved;
        if (reserved > 0) openRequests += 1;
      }
      return {
        ...limitUsage(department.limits[0]?.amount ?? 0, commitment),
        department: { id: department.id, name: department.name },
        managerName: department.manager?.name ?? null,
        openRequests,
      };
    });
  }
}
