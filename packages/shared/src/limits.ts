import type { RequestStatus } from './status';

export interface Commitment {
  spent: number;
  reserved: number;
}

/**
 * How much of a department limit one request takes. Goods that arrived are spent; everything
 * submitted and still on its way is reserved. Drafts, returned, rejected and cancelled requests
 * take nothing, and closing an order short gives the missing part back.
 */
export function commitmentOf(status: RequestStatus, total: number, received: number): Commitment {
  switch (status) {
    case 'PENDING':
    case 'APPROVED':
    case 'ORDERED':
      return { spent: received, reserved: total - received };
    case 'RECEIVED':
    case 'CLOSED':
      return { spent: received, reserved: 0 };
    default:
      return { spent: 0, reserved: 0 };
  }
}

export type LimitHealth = 'OK' | 'TIGHT' | 'OVER';

export interface LimitUsage extends Commitment {
  limit: number;
  /** Negative when the department has committed more than its limit. */
  available: number;
  health: LimitHealth;
}

const TIGHT_SHARE = 0.85;

export function limitUsage(limit: number, commitment: Commitment): LimitUsage {
  const used = commitment.spent + commitment.reserved;
  const health = used > limit ? 'OVER' : used > 0 && used >= limit * TIGHT_SHARE ? 'TIGHT' : 'OK';
  return { ...commitment, limit, available: limit - used, health };
}
