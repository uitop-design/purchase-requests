export const REQUEST_STATUSES = [
  'DRAFT',
  'PENDING',
  'RETURNED',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
  'ORDERED',
  'RECEIVED',
  'CLOSED',
] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  DRAFT: 'Draft',
  PENDING: 'In approval',
  RETURNED: 'Returned',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  CANCELLED: 'Cancelled',
  ORDERED: 'Ordered',
  RECEIVED: 'Received',
  CLOSED: 'Closed short',
};

/** Only the requester edits, and only while nobody is reviewing. */
export const isEditable = (status: RequestStatus): boolean =>
  status === 'DRAFT' || status === 'RETURNED';

/** A request can be withdrawn until an order goes out to the supplier. */
export const isCancellable = (status: RequestStatus): boolean =>
  isEditable(status) || status === 'PENDING' || status === 'APPROVED';
