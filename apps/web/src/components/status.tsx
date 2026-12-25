import {
  ORDER_STATUS_LABELS,
  type OrderStatus,
  REQUEST_STATUS_LABELS,
  type RequestStatus,
} from '@purchase-requests/shared';
import { Tag, type Tone } from './ui';

const REQUEST_TONES: Record<RequestStatus, Tone> = {
  DRAFT: 'neutral',
  PENDING: 'amber',
  RETURNED: 'red',
  APPROVED: 'green',
  REJECTED: 'red',
  CANCELLED: 'neutral',
  ORDERED: 'blue',
  RECEIVED: 'solid',
  CLOSED: 'solid',
};

const ORDER_TONES: Record<OrderStatus, Tone> = {
  OPEN: 'blue',
  PARTIAL: 'amber',
  RECEIVED: 'solid',
  CLOSED: 'solid',
};

export const RequestStatusTag = ({ status }: { status: RequestStatus }) => (
  <Tag tone={REQUEST_TONES[status]}>{REQUEST_STATUS_LABELS[status]}</Tag>
);

export const OrderStatusTag = ({ status }: { status: OrderStatus }) => (
  <Tag tone={ORDER_TONES[status]}>{ORDER_STATUS_LABELS[status]}</Tag>
);
