import type { Prisma } from '@prisma/client';
import { documentNumber } from '@purchase-requests/shared';

/** Takes the next number of the year; the counter row lock keeps concurrent callers apart. */
export async function nextNumber(
  tx: Prisma.TransactionClient,
  prefix: 'PR' | 'PO',
  year: number,
): Promise<string> {
  const counter = await tx.counter.upsert({
    where: { key: `${prefix}-${year}` },
    create: { key: `${prefix}-${year}`, value: 1 },
    update: { value: { increment: 1 } },
  });
  return documentNumber(prefix, year, counter.value);
}
