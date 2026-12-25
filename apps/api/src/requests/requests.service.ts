import { Injectable } from '@nestjs/common';
import type { EventType, Prisma } from '@prisma/client';
import {
  approvalRoute,
  isCancellable,
  isEditable,
  type RequestFilters,
  requestTotal,
  type SaveRequestInput,
} from '@purchase-requests/shared';
import { currentQuarter, fromDbDate, now, toDbDate, todayIso } from '../common/clock';
import type { Actor } from '../common/current-user';
import { badRequest, conflict, forbidden, notFound } from '../common/errors';
import { nextNumber } from '../common/numbering';
import { LimitsService } from '../limits/limits.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  detailInclude,
  type RequestDetail,
  type RequestSummary,
  summaryInclude,
  toDetail,
  toSummary,
} from './requests.views';

export interface RequestPage {
  items: RequestSummary[];
  total: number;
  page: number;
  pageSize: number;
  /** Sum of all matching requests, not just of this page. */
  value: number;
}

@Injectable()
export class RequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly limits: LimitsService,
  ) {}

  async list(filters: RequestFilters, actor: Actor): Promise<RequestPage> {
    const { q, page, pageSize } = filters;
    const contains = { contains: q, mode: 'insensitive' } as const;
    const where: Prisma.PurchaseRequestWhereInput = {
      status: filters.status,
      departmentId: filters.departmentId,
      supplierId: filters.supplierId,
      requesterId: filters.mine ? actor.id : undefined,
      // Drafts are private until they are submitted.
      NOT: { status: 'DRAFT', requesterId: { not: actor.id } },
      OR: q
        ? [
            { number: contains },
            { title: contains },
            { supplier: { name: contains } },
            { requester: { name: contains } },
          ]
        : undefined,
    };
    const [rows, aggregate] = await Promise.all([
      this.prisma.purchaseRequest.findMany({
        where,
        include: summaryInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.purchaseRequest.aggregate({ where, _count: true, _sum: { total: true } }),
    ]);
    return {
      items: rows.map(toSummary),
      total: aggregate._count,
      page,
      pageSize,
      value: aggregate._sum.total ?? 0,
    };
  }

  async get(id: string, actor: Actor): Promise<RequestDetail> {
    const [row, people] = await Promise.all([
      this.prisma.purchaseRequest.findUnique({ where: { id }, include: detailInclude }),
      this.prisma.user.findMany({
        select: { id: true, name: true, role: true },
        orderBy: { name: 'asc' },
      }),
    ]);
    if (!row || (row.status === 'DRAFT' && row.requesterId !== actor.id)) {
      throw notFound('Request');
    }
    return toDetail(row, actor, people);
  }

  async create(input: SaveRequestInput, actor: Actor): Promise<RequestDetail> {
    await this.assertSupplier(input.supplierId);
    const id = await this.prisma.$transaction(async (tx) => {
      const createdAt = now();
      const request = await tx.purchaseRequest.create({
        data: {
          ...this.fields(input),
          number: await nextNumber(tx, 'PR', createdAt.getFullYear()),
          requesterId: actor.id,
          departmentId: actor.departmentId,
          createdAt,
          items: { create: this.itemRows(input) },
        },
      });
      await this.log(tx, request.id, actor, 'CREATED');
      return request.id;
    });
    return this.get(id, actor);
  }

  async update(id: string, input: SaveRequestInput, actor: Actor): Promise<RequestDetail> {
    await this.assertSupplier(input.supplierId);
    await this.prisma.$transaction(async (tx) => {
      const request = await this.lock(tx, id);
      this.assertOwnEditable(request, actor);
      await tx.requestItem.deleteMany({ where: { requestId: id } });
      await tx.purchaseRequest.update({
        where: { id },
        data: { ...this.fields(input), items: { create: this.itemRows(input) } },
      });
      // Drafts change freely; edits after a review belong to the history.
      if (request.status === 'RETURNED') await this.log(tx, id, actor, 'EDITED');
    });
    return this.get(id, actor);
  }

  async remove(id: string, actor: Actor): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const request = await this.lock(tx, id);
      this.assertOwnEditable(request, actor);
      if (request.status !== 'DRAFT') {
        throw conflict('invalid_status', 'A submitted request can only be cancelled');
      }
      await tx.purchaseRequest.delete({ where: { id } });
    });
  }

  /** Starts a new approval round and reserves the total from the department's current quarter. */
  async submit(id: string, actor: Actor): Promise<RequestDetail> {
    await this.prisma.$transaction(async (tx) => {
      const request = await this.lock(tx, id);
      this.assertOwnEditable(request, actor);
      // A draft can lie around long enough for its date to pass.
      this.assertNeededBy(fromDbDate(request.neededBy));
      const supplier = await tx.supplier.findUniqueOrThrow({ where: { id: request.supplierId } });
      if (!supplier.active) {
        throw badRequest('supplier_inactive', `${supplier.name} is no longer an active supplier`);
      }

      // Two submissions of one department must not both see the same free amount.
      await tx.$queryRaw`SELECT id FROM "Department" WHERE id = ${request.departmentId} FOR UPDATE`;
      const quarter = currentQuarter();
      const usage = await this.limits.forDepartment(tx, request.departmentId, quarter);
      const overLimit = request.total > usage.available;
      const route = approvalRoute(request.total, overLimit);
      const round = request.round + 1;

      await tx.purchaseRequest.update({
        where: { id },
        data: {
          status: 'PENDING',
          quarter,
          overLimit,
          round,
          submittedAt: now(),
          steps: { create: route.map((stage, position) => ({ round, position, stage })) },
        },
      });
      await this.log(tx, id, actor, 'SUBMITTED', overLimit ? 'Over the department limit' : '');
    });
    return this.get(id, actor);
  }

  async cancel(id: string, actor: Actor): Promise<RequestDetail> {
    await this.prisma.$transaction(async (tx) => {
      const request = await this.lock(tx, id);
      if (request.requesterId !== actor.id) {
        throw forbidden('Only the requester can cancel a request');
      }
      if (!isCancellable(request.status)) {
        throw conflict('invalid_status', 'This request can no longer be cancelled');
      }
      await tx.approvalStep.updateMany({
        where: { requestId: id, status: 'WAITING' },
        data: { status: 'SKIPPED' },
      });
      await tx.purchaseRequest.update({ where: { id }, data: { status: 'CANCELLED' } });
      await this.log(tx, id, actor, 'CANCELLED');
    });
    return this.get(id, actor);
  }

  async comment(id: string, text: string, actor: Actor): Promise<RequestDetail> {
    await this.get(id, actor);
    await this.log(this.prisma, id, actor, 'COMMENT', text);
    return this.get(id, actor);
  }

  /** Reads the request and holds its row until the transaction ends. */
  async lock(tx: Prisma.TransactionClient, id: string) {
    await tx.$queryRaw`SELECT id FROM "PurchaseRequest" WHERE id = ${id} FOR UPDATE`;
    const request = await tx.purchaseRequest.findUnique({
      where: { id },
      include: { department: { select: { managerId: true } } },
    });
    if (!request) throw notFound('Request');
    return request;
  }

  async log(
    client: Prisma.TransactionClient,
    requestId: string,
    actor: Actor,
    type: EventType,
    detail = '',
  ): Promise<void> {
    await client.requestEvent.create({
      data: { requestId, actorId: actor.id, type, detail, createdAt: now() },
    });
  }

  private fields(input: SaveRequestInput) {
    this.assertNeededBy(input.neededBy);
    return {
      title: input.title,
      justification: input.justification,
      supplierId: input.supplierId,
      neededBy: toDbDate(input.neededBy),
      total: requestTotal(input.items),
    };
  }

  private itemRows(input: SaveRequestInput) {
    return input.items.map((item, position) => ({ ...item, position }));
  }

  private assertNeededBy(date: string): void {
    if (date < todayIso()) {
      throw badRequest('needed_by_past', 'The needed-by date is in the past');
    }
  }

  private assertOwnEditable(
    request: { requesterId: string; status: Parameters<typeof isEditable>[0] },
    actor: Actor,
  ): void {
    if (request.requesterId !== actor.id) {
      throw forbidden('Only the requester can change a request');
    }
    if (!isEditable(request.status)) {
      throw conflict('invalid_status', 'Only drafts and returned requests can be changed');
    }
  }

  private async assertSupplier(id: string): Promise<void> {
    const supplier = await this.prisma.supplier.findUnique({ where: { id } });
    if (!supplier) throw badRequest('unknown_supplier', 'Pick a supplier from the list');
    if (!supplier.active) {
      throw badRequest('supplier_inactive', `${supplier.name} is no longer an active supplier`);
    }
  }
}
