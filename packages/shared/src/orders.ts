export const ORDER_STATUSES = ['OPEN', 'PARTIAL', 'RECEIVED', 'CLOSED'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  OPEN: 'Awaiting delivery',
  PARTIAL: 'Partly received',
  RECEIVED: 'Received',
  CLOSED: 'Closed short',
};

export interface OrderedLine {
  quantity: number;
  received: number;
}

export function orderStatus(lines: OrderedLine[], closed: boolean): OrderStatus {
  if (lines.every((line) => line.received >= line.quantity)) return 'RECEIVED';
  if (closed) return 'CLOSED';
  return lines.some((line) => line.received > 0) ? 'PARTIAL' : 'OPEN';
}

export const documentNumber = (prefix: 'PR' | 'PO', year: number, sequence: number): string =>
  `${prefix}-${year}-${String(sequence).padStart(4, '0')}`;
