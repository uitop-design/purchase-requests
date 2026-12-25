import type {
  ApprovalStage,
  DecisionInput,
  LimitUsage,
  OrderStatus,
  ReceiptInput,
  RequestStatus,
  SaveLimitInput,
  SaveRequestInput,
  SaveSupplierInput,
  UserRole,
} from '@purchase-requests/shared';

type Ref = { id: string; name: string };

export interface Directory {
  today: string;
  quarter: string;
  users: { id: string; name: string; title: string; role: UserRole; department: Ref }[];
  departments: { id: string; name: string; managerId: string | null }[];
}
export type Person = Directory['users'][number];

export interface RequestSummary {
  id: string;
  number: string;
  title: string;
  status: RequestStatus;
  requester: Ref;
  department: Ref;
  supplier: Ref;
  total: number;
  overLimit: boolean;
  neededBy: string;
  createdAt: string;
  submittedAt: string | null;
  waitingFor: ApprovalStage | null;
}

export interface RequestPageData {
  items: RequestSummary[];
  total: number;
  page: number;
  pageSize: number;
  value: number;
}

export interface RequestItem {
  id: string;
  description: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  total: number;
  received: number;
}

export interface ApprovalStep {
  id: string;
  round: number;
  stage: ApprovalStage;
  status: 'WAITING' | 'APPROVED' | 'REJECTED' | 'RETURNED' | 'SKIPPED';
  candidates: string[];
  decidedBy: string | null;
  decidedAt: string | null;
  comment: string;
}

export type EventType =
  | 'CREATED'
  | 'EDITED'
  | 'SUBMITTED'
  | 'STEP_APPROVED'
  | 'APPROVED'
  | 'REJECTED'
  | 'RETURNED'
  | 'CANCELLED'
  | 'COMMENT'
  | 'ORDERED'
  | 'GOODS_RECEIVED'
  | 'ORDER_CLOSED';

export interface RequestEvent {
  id: string;
  type: EventType;
  actor: Ref;
  detail: string;
  createdAt: string;
}

export interface RequestDetail extends Omit<RequestSummary, 'supplier' | 'requester'> {
  justification: string;
  quarter: string | null;
  round: number;
  requester: Ref & { title: string };
  supplier: Ref & { email: string; paymentDays: number; active: boolean };
  items: RequestItem[];
  steps: ApprovalStep[];
  events: RequestEvent[];
  order: { id: string; number: string; expectedDate: string; status: OrderStatus } | null;
  can: { edit: boolean; submit: boolean; decide: boolean; cancel: boolean; order: boolean };
}

export interface ApprovalsOverview {
  waiting: (RequestSummary & { justification: string; usage: LimitUsage | null })[];
  decided: {
    stepId: string;
    stage: ApprovalStage;
    decision: 'APPROVED' | 'REJECTED' | 'RETURNED';
    decidedAt: string;
    comment: string;
    request: { id: string; number: string; title: string; total: number; status: RequestStatus };
  }[];
}

export interface DepartmentUsage extends LimitUsage {
  department: Ref;
  managerName: string | null;
  openRequests: number;
}

export interface QuarterLimits {
  quarter: string;
  total: LimitUsage;
  departments: DepartmentUsage[];
}

export interface Supplier extends SaveSupplierInput {
  id: string;
  orderCount: number;
  receivedValue: number;
  openRequests: number;
}

export interface OrderSummary {
  id: string;
  number: string;
  status: OrderStatus;
  createdAt: string;
  expectedDate: string;
  overdue: boolean;
  request: { id: string; number: string; title: string };
  supplier: Ref;
  department: Ref;
  total: number;
  receivedValue: number;
}

export interface OrderDetail extends OrderSummary {
  createdBy: string;
  requester: Ref;
  supplier: Ref & { contactName: string; email: string; paymentDays: number };
  items: Omit<RequestItem, 'total'>[];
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

export interface Overview {
  limits: QuarterLimits;
  pipeline: {
    pending: { count: number; value: number };
    toOrder: { count: number; value: number };
    inDelivery: { count: number; overdue: number };
    approvalDays: number | null;
  };
  waitingByStage: { stage: ApprovalStage; label: string; count: number; value: number }[];
  months: { month: string; approved: number; received: number }[];
  recent: {
    id: string;
    type: EventType;
    actor: string;
    createdAt: string;
    request: { id: string; number: string; title: string };
  }[];
}

export interface RequestQuery {
  status?: string;
  departmentId?: string;
  supplierId?: string;
  mine?: string;
  q?: string;
  page?: string;
}

let currentUserId = '';

/** Every call is made on behalf of the person picked in the header. */
export function setCurrentUser(id: string): void {
  currentUserId = id;
}

interface ErrorBody {
  message?: string;
  issues?: { path: string; message: string }[];
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    headers: {
      ...(currentUserId && { 'X-User-Id': currentUserId }),
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    const error = (await response.json().catch(() => ({}))) as ErrorBody;
    const issue = error.issues?.[0];
    throw new Error(
      issue ? issue.message : (error.message ?? `Request failed (${response.status})`),
    );
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}

function search(params: object): string {
  const entries = Object.entries(params).filter(([, value]) => value);
  return entries.length ? `?${new URLSearchParams(entries)}` : '';
}

export const api = {
  directory: () => call<Directory>('GET', '/directory'),
  overview: () => call<Overview>('GET', '/overview'),

  requests: (query: RequestQuery) => call<RequestPageData>('GET', `/requests${search(query)}`),
  request: (id: string) => call<RequestDetail>('GET', `/requests/${id}`),
  createRequest: (input: SaveRequestInput) => call<RequestDetail>('POST', '/requests', input),
  updateRequest: (id: string, input: SaveRequestInput) =>
    call<RequestDetail>('PUT', `/requests/${id}`, input),
  deleteRequest: (id: string) => call<void>('DELETE', `/requests/${id}`),
  submitRequest: (id: string) => call<RequestDetail>('POST', `/requests/${id}/submit`),
  cancelRequest: (id: string) => call<RequestDetail>('POST', `/requests/${id}/cancel`),
  decide: (id: string, input: DecisionInput) =>
    call<RequestDetail>('POST', `/requests/${id}/decision`, input),
  comment: (id: string, comment: string) =>
    call<RequestDetail>('POST', `/requests/${id}/comments`, { comment }),
  placeOrder: (id: string, expectedDate: string) =>
    call<OrderDetail>('POST', `/requests/${id}/order`, { expectedDate }),

  approvals: () => call<ApprovalsOverview>('GET', '/approvals'),

  orders: (status: string) => call<OrderSummary[]>('GET', `/orders${search({ status })}`),
  order: (id: string) => call<OrderDetail>('GET', `/orders/${id}`),
  receive: (id: string, input: ReceiptInput) =>
    call<OrderDetail>('POST', `/orders/${id}/receipts`, input),
  closeOrder: (id: string, reason: string) =>
    call<OrderDetail>('POST', `/orders/${id}/close`, { reason }),

  limits: (quarter: string) => call<QuarterLimits>('GET', `/limits${search({ quarter })}`),
  saveLimit: (departmentId: string, input: SaveLimitInput) =>
    call<DepartmentUsage>('PUT', `/limits/${departmentId}`, input),

  suppliers: () => call<Supplier[]>('GET', '/suppliers'),
  createSupplier: (input: SaveSupplierInput) => call<{ id: string }>('POST', '/suppliers', input),
  updateSupplier: (id: string, input: SaveSupplierInput) =>
    call<{ id: string }>('PUT', `/suppliers/${id}`, input),
};
