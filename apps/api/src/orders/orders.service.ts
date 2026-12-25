import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  type CloseOrderInput,
  type CreateOrderInput,
  type OrderFilters,
  type OrderStatus,
  orderStatus,
  type ReceiptInput,
} from '@purchase-requests/shared';
import { fromDbDate, now, toDbDate, todayIso } from '../common/clock';
import type { Actor } from '../common/current-user';
import { badRequest, conflict, forbidden, notFound } from '../common/errors';
import { nextNumber } from '../common/numbering';
import { PrismaService } from '../prisma/prisma.service';
import { RequestsService } from '../requests/requests.service';

const ref = { select: { id: true, name: true } } as const;

const include = {
  createdBy: ref,
  request: {
    include: {
      supplier: true,
      department: ref,
      requester: ref,
      items: {
        orderBy: { position: 'asc' },
        include: { receiptLines: { select: { quantity: true } } },
      },
    },
  },
  receipts: {
    orderBy: { receivedAt: 'desc' },
    include: { receivedBy: ref, lines: { include: { item: true } } },
  },
} satisfies Prisma.PurchaseOrderInclude;

type OrderRow = Prisma.PurchaseOrderGetPayload<{ include: typeof include }>;

export interface OrderSummary {
  id: string;
  number: string;
  status: OrderStatus;
  createdAt: string;
  expectedDate: string;
  overdue: boolean;
  request: { id: string; number: string; title: string };
  supplier: { id: string; name: string };
  department: { id: string; name: string };
  total: number;
  receivedValue: number;
}

export interface OrderDetail extends OrderSummary {
  createdBy: string;
  requester: { id: string; name: string };
  supplier: { id: string; name: string; contactName: string; email: string; paymentDays: number };
  items: {
    id: string;
    description: string;
    unit: string;
    unitPrice: number;
    quantity: number;
    received: number;
  }[];
  receipts: {
    id: string;
    receivedAt: string;
    receivedBy: string;
    note: string;
    value: number;
    lines: { itemId: string; description: string; unit: string; quantity: number }[];
  }[];
  can: { receive: boolean; close: boolean };
}

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requests: RequestsService,
  ) {}

  async list(filters: OrderFilters): Promise<OrderSummary[]> {
    const rows = await this.prisma.purchaseOrder.findMany({
      include,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return rows
      .map((row) => this.toSummary(row))
      .filter((order) => !filters.status || order.status === filters.status);
  }

  async get(id: string, actor: Actor): Promise<OrderDetail> {
    const row = await this.prisma.purchaseOrder.findUnique({ where: { id }, include });
    if (!row) throw notFound('Order');
    const summary = this.toSummary(row);
    const open = summary.status === 'OPEN' || summary.status === 'PARTIAL';
    const { supplier } = row.request;
    return {
      ...summary,
      createdBy: row.createdBy.name,
      requester: row.request.requester,
      supplier: {
        id: supplier.id,
        name: supplier.name,
        contactName: supplier.contactName,
        email: supplier.email,
        paymentDays: supplier.paymentDays,
      },
      items: this.items(row),
      receipts: row.receipts.map((receipt) => ({
        id: receipt.id,
        receivedAt: receipt.receivedAt.toISOString(),
        receivedBy: receipt.receivedBy.name,
        note: receipt.note,
        value: receipt.lines.reduce((sum, line) => sum + line.quantity * line.item.unitPrice, 0),
        lines: receipt.lines
          .sort((a, b) => a.item.position - b.item.position)
          .map((line) => ({
            itemId: line.itemId,
            description: line.item.description,
            unit: line.item.unit,
            quantity: line.quantity,
          })),
      })),
      can: {
        receive: open && this.mayReceive(actor, row.request.requesterId),
        close: open && actor.role === 'BUYER',
      },
    };
  }

  async create(requestId: string, input: CreateOrderInput, actor: Actor): Promise<OrderDetail> {
    if (actor.role !== 'BUYER') throw forbidden('Only buyers can place orders');
    if (input.expectedDate < todayIso()) {
      throw badRequest('expected_date_past', 'The expected delivery date is in the past');
    }
    const orderId = await this.prisma.$transaction(async (tx) => {
      const request = await this.requests.lock(tx, requestId);
      if (request.status !== 'APPROVED') {
        throw conflict('invalid_status', 'Only approved requests can be ordered');
      }
      const createdAt = now();
      const order = await tx.purchaseOrder.create({
        data: {
          number: await nextNumber(tx, 'PO', createdAt.getFullYear()),
          requestId,
          createdById: actor.id,
          createdAt,
          expectedDate: toDbDate(input.expectedDate),
        },
      });
      await tx.purchaseRequest.update({ where: { id: requestId }, data: { status: 'ORDERED' } });
      await this.requests.log(tx, requestId, actor, 'ORDERED', order.number);
      return order.id;
    });
    return this.get(orderId, actor);
  }

  /** Books a delivery, full or partial. The last missing piece completes the request. */
  async receive(id: string, input: ReceiptInput, actor: Actor): Promise<OrderDetail> {
    const requestId = await this.requestIdOf(id);
    await this.prisma.$transaction(async (tx) => {
      const request = await this.requests.lock(tx, requestId);
      if (!this.mayReceive(actor, request.requesterId)) {
        throw forbidden('Deliveries are booked by buyers or the requester');
      }
      if (request.status !== 'ORDERED') {
        throw conflict('invalid_status', 'This order is already completed');
      }
      const items = await tx.requestItem.findMany({
        where: { requestId },
        include: { receiptLines: { select: { quantity: true } } },
      });
      const open = new Map(
        items.map((item) => [
          item.id,
          item.quantity - item.receiptLines.reduce((sum, line) => sum + line.quantity, 0),
        ]),
      );
      for (const line of input.lines) {
        const left = open.get(line.itemId);
        if (left === undefined) throw badRequest('unknown_item', 'Item is not part of this order');
        if (line.quantity > left) {
          throw badRequest(
            'over_receipt',
            `Only ${left} still to be delivered for one of the items`,
          );
        }
        open.set(line.itemId, left - line.quantity);
      }

      await tx.receipt.create({
        data: {
          orderId: id,
          receivedById: actor.id,
          receivedAt: now(),
          note: input.note,
          lines: { create: input.lines },
        },
      });
      const complete = [...open.values()].every((left) => left === 0);
      if (complete) {
        await tx.purchaseRequest.update({ where: { id: requestId }, data: { status: 'RECEIVED' } });
      }
      await this.requests.log(
        tx,
        requestId,
        actor,
        'GOODS_RECEIVED',
        complete ? 'Delivery complete' : 'Partial delivery',
      );
    });
    return this.get(id, actor);
  }

  /** Writes off what the supplier will not deliver and frees the reserved amount. */
  async close(id: string, input: CloseOrderInput, actor: Actor): Promise<OrderDetail> {
    if (actor.role !== 'BUYER') throw forbidden('Only buyers can close orders');
    const requestId = await this.requestIdOf(id);
    await this.prisma.$transaction(async (tx) => {
      const request = await this.requests.lock(tx, requestId);
      if (request.status !== 'ORDERED') {
        throw conflict('invalid_status', 'This order is already completed');
      }
      await tx.purchaseOrder.update({ where: { id }, data: { closedAt: now() } });
      await tx.purchaseRequest.update({ where: { id: requestId }, data: { status: 'CLOSED' } });
      await this.requests.log(tx, requestId, actor, 'ORDER_CLOSED', input.reason);
    });
    return this.get(id, actor);
  }

  private async requestIdOf(orderId: string): Promise<string> {
    const order = await this.prisma.purchaseOrder.findUnique({
      where: { id: orderId },
      select: { requestId: true },
    });
    if (!order) throw notFound('Order');
    return order.requestId;
  }

  private mayReceive(actor: Actor, requesterId: string): boolean {
    return actor.role === 'BUYER' || actor.id === requesterId;
  }

  private items(row: OrderRow): OrderDetail['items'] {
    return row.request.items.map((item) => ({
      id: item.id,
      description: item.description,
      unit: item.unit,
      unitPrice: item.unitPrice,
      quantity: item.quantity,
      received: item.receiptLines.reduce((sum, line) => sum + line.quantity, 0),
    }));
  }

  private toSummary(row: OrderRow): OrderSummary {
    const items = this.items(row);
    const status = orderStatus(items, row.closedAt !== null);
    const expectedDate = fromDbDate(row.expectedDate);
    const { request } = row;
    return {
      id: row.id,
      number: row.number,
      status,
      createdAt: row.createdAt.toISOString(),
      expectedDate,
      overdue: (status === 'OPEN' || status === 'PARTIAL') && expectedDate < todayIso(),
      request: { id: request.id, number: request.number, title: request.title },
      supplier: { id: request.supplier.id, name: request.supplier.name },
      department: request.department,
      total: request.total,
      receivedValue: items.reduce((sum, item) => sum + item.received * item.unitPrice, 0),
    };
  }
}
