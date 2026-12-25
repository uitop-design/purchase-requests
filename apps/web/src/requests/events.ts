import type { EventType } from '../lib/api';

/** Reads as "<person> <text>". */
export const EVENT_TEXT: Record<EventType, string> = {
  CREATED: 'created the request',
  EDITED: 'revised the request',
  SUBMITTED: 'submitted for approval',
  STEP_APPROVED: 'approved',
  APPROVED: 'approved',
  REJECTED: 'rejected the request',
  RETURNED: 'returned the request',
  CANCELLED: 'cancelled the request',
  COMMENT: 'commented',
  ORDERED: 'placed the order',
  GOODS_RECEIVED: 'booked a delivery',
  ORDER_CLOSED: 'closed the order short',
};
