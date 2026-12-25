import type { Prisma } from '@prisma/client';
import {
  type ApprovalStage,
  canSignStage,
  isCancellable,
  isEditable,
  lineTotal,
  type OrderStatus,
  orderStatus,
  type RequestStatus,
} from '@purchase-requests/shared';
import { fromDbDate } from '../common/clock';
import type { Actor } from '../common/current-user';

const ref = { select: { id: true, name: true } } as const;

export const summaryInclude = {
  requester: ref,
  department: { select: { id: true, name: true, managerId: true } },
  supplier: ref,
  steps: { where: { status: 'WAITING' }, orderBy: { position: 'asc' }, take: 1 },
} satisfies Prisma.PurchaseRequestInclude;

export type SummaryRow = Prisma.PurchaseRequestGetPayload<{ include: typeof summaryInclude }>;

export interface RequestSummary {
  id: string;
  number: string;
  title: string;
  status: RequestStatus;
  requester: { id: string; name: string };
  department: { id: string; name: string };
  supplier: { id: string; name: string };
  total: number;
  overLimit: boolean;
  neededBy: string;
  createdAt: string;
  submittedAt: string | null;
  /** Stage that has to sign next while the request is in approval. */
  waitingFor: ApprovalStage | null;
}

export function toSummary(row: SummaryRow): RequestSummary {
  return {
    id: row.id,
    number: row.number,
    title: row.title,
    status: row.status,
    requester: row.requester,
    department: { id: row.department.id, name: row.department.name },
    supplier: row.supplier,
    total: row.total,
    overLimit: row.overLimit,
    neededBy: fromDbDate(row.neededBy),
    createdAt: row.createdAt.toISOString(),
    submittedAt: row.submittedAt?.toISOString() ?? null,
    waitingFor: row.status === 'PENDING' ? (row.steps[0]?.stage ?? null) : null,
  };
}

export const detailInclude = {
  requester: { select: { id: true, name: true, title: true } },
  department: { select: { id: true, name: true, managerId: true } },
  supplier: true,
  items: {
    orderBy: { position: 'asc' },
    include: { receiptLines: { select: { quantity: true } } },
  },
  steps: { orderBy: [{ round: 'asc' }, { position: 'asc' }], include: { decidedBy: ref } },
  events: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], include: { actor: ref } },
  order: { select: { id: true, number: true, expectedDate: true, closedAt: true } },
} satisfies Prisma.PurchaseRequestInclude;

export type DetailRow = Prisma.PurchaseRequestGetPayload<{ include: typeof detailInclude }>;

export interface RequestDetail extends Omit<RequestSummary, 'supplier' | 'requester'> {
  justification: string;
  quarter: string | null;
  round: number;
  requester: { id: string; name: string; title: string };
  supplier: { id: string; name: string; email: string; paymentDays: number; active: boolean };
  items: {
    id: string;
    description: string;
    unit: string;
    quantity: number;
    unitPrice: number;
    total: number;
    received: number;
  }[];
  steps: {
    id: string;
    round: number;
    stage: ApprovalStage;
    status: DetailRow['steps'][number]['status'];
    /** People who may sign, listed while the step is still waiting. */
    candidates: string[];
    decidedBy: string | null;
    decidedAt: string | null;
    comment: string;
  }[];
  events: {
    id: string;
    type: DetailRow['events'][number]['type'];
    actor: { id: string; name: string };
    detail: string;
    createdAt: string;
  }[];
  order: { id: string; number: string; expectedDate: string; status: OrderStatus } | null;
  can: { edit: boolean; submit: boolean; decide: boolean; cancel: boolean; order: boolean };
}

export type PotentialSigner = Pick<Actor, 'id' | 'name' | 'role'>;

export function toDetail(row: DetailRow, actor: Actor, people: PotentialSigner[]): RequestDetail {
  const signing = { requesterId: row.requesterId, managerId: row.department.managerId };
  const current =
    row.status === 'PENDING' ? row.steps.find((step) => step.status === 'WAITING') : undefined;
  const own = row.requesterId === actor.id;
  const editable = own && isEditable(row.status);
  const items = row.items.map(({ receiptLines, ...item }) => ({
    id: item.id,
    description: item.description,
    unit: item.unit,
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    total: lineTotal(item),
    received: receiptLines.reduce((sum, line) => sum + line.quantity, 0),
  }));

  return {
    id: row.id,
    number: row.number,
    title: row.title,
    justification: row.justification,
    status: row.status,
    requester: row.requester,
    department: { id: row.department.id, name: row.department.name },
    supplier: {
      id: row.supplier.id,
      name: row.supplier.name,
      email: row.supplier.email,
      paymentDays: row.supplier.paymentDays,
      active: row.supplier.active,
    },
    total: row.total,
    overLimit: row.overLimit,
    quarter: row.quarter,
    round: row.round,
    neededBy: fromDbDate(row.neededBy),
    createdAt: row.createdAt.toISOString(),
    submittedAt: row.submittedAt?.toISOString() ?? null,
    waitingFor: current?.stage ?? null,
    items,
    steps: row.steps.map((step) => ({
      id: step.id,
      round: step.round,
      stage: step.stage,
      status: step.status,
      candidates:
        step.status === 'WAITING'
          ? people
              .filter((person) => canSignStage(step.stage, person, signing))
              .map((person) => person.name)
          : [],
      decidedBy: step.decidedBy?.name ?? null,
      decidedAt: step.decidedAt?.toISOString() ?? null,
      comment: step.comment,
    })),
    events: row.events.map((event) => ({
      id: event.id,
      type: event.type,
      actor: event.actor,
      detail: event.detail,
      createdAt: event.createdAt.toISOString(),
    })),
    order: row.order && {
      id: row.order.id,
      number: row.order.number,
      expectedDate: fromDbDate(row.order.expectedDate),
      status: orderStatus(items, row.order.closedAt !== null),
    },
    can: {
      edit: editable,
      submit: editable,
      decide: current !== undefined && canSignStage(current.stage, actor, signing),
      cancel: own && isCancellable(row.status),
      order: actor.role === 'BUYER' && row.status === 'APPROVED',
    },
  };
}
