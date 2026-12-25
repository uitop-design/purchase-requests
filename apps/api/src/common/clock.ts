import { quarterOf } from '@purchase-requests/shared';
import { env } from '../env';

// With APP_NOW set the clock starts there and keeps ticking, so events stay in order.
const offset = env.APP_NOW ? new Date(env.APP_NOW).getTime() - Date.now() : 0;

export const now = (): Date => new Date(Date.now() + offset);

/** Postgres DATE columns come back as midnight UTC; these keep them as plain ISO dates. */
export const toDbDate = (iso: string): Date => new Date(`${iso}T00:00:00Z`);
export const fromDbDate = (date: Date): string => date.toISOString().slice(0, 10);

/** Calendar date of a moment in the server's own time zone. */
export function localDate(moment: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${moment.getFullYear()}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}`;
}

export const todayIso = (): string => localDate(now());
export const currentQuarter = (): string => quarterOf(todayIso());
