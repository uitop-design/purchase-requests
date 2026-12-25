import { Injectable } from '@nestjs/common';
import type { SaveSupplierInput } from '@purchase-requests/shared';
import type { Actor } from '../common/current-user';
import { conflict, forbidden, notFound } from '../common/errors';
import { PrismaService } from '../prisma/prisma.service';

export interface SupplierItem extends SaveSupplierInput {
  id: string;
  orderCount: number;
  /** Value of the goods received so far. */
  receivedValue: number;
  /** Requests that are being approved or waiting for delivery. */
  openRequests: number;
}

@Injectable()
export class SuppliersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<SupplierItem[]> {
    const suppliers = await this.prisma.supplier.findMany({
      include: {
        requests: {
          select: {
            status: true,
            order: { select: { id: true } },
            items: { select: { unitPrice: true, receiptLines: { select: { quantity: true } } } },
          },
        },
      },
      orderBy: [{ active: 'desc' }, { name: 'asc' }],
    });
    return suppliers.map(({ requests, createdAt: _createdAt, ...supplier }) => ({
      ...supplier,
      orderCount: requests.filter((request) => request.order).length,
      openRequests: requests.filter((request) =>
        ['PENDING', 'APPROVED', 'ORDERED'].includes(request.status),
      ).length,
      receivedValue: requests
        .flatMap((request) => request.items)
        .reduce(
          (sum, item) =>
            sum + item.unitPrice * item.receiptLines.reduce((qty, line) => qty + line.quantity, 0),
          0,
        ),
    }));
  }

  async create(input: SaveSupplierInput, actor: Actor): Promise<{ id: string }> {
    this.assertBuyer(actor);
    await this.assertNameFree(input.name);
    return this.prisma.supplier.create({ data: input, select: { id: true } });
  }

  async update(id: string, input: SaveSupplierInput, actor: Actor): Promise<{ id: string }> {
    this.assertBuyer(actor);
    if (!(await this.prisma.supplier.findUnique({ where: { id } }))) throw notFound('Supplier');
    await this.assertNameFree(input.name, id);
    return this.prisma.supplier.update({ where: { id }, data: input, select: { id: true } });
  }

  private assertBuyer(actor: Actor): void {
    if (actor.role !== 'BUYER') throw forbidden('Only buyers can manage suppliers');
  }

  private async assertNameFree(name: string, exceptId?: string): Promise<void> {
    const taken = await this.prisma.supplier.findFirst({
      where: { name: { equals: name, mode: 'insensitive' }, NOT: { id: exceptId } },
    });
    if (taken) throw conflict('supplier_exists', `${taken.name} is already in the list`);
  }
}
