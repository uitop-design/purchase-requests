export const CURRENCY = 'EUR';

const full = new Intl.NumberFormat('en-IE', { style: 'currency', currency: CURRENCY });
const compact = new Intl.NumberFormat('en-IE', {
  style: 'currency',
  currency: CURRENCY,
  notation: 'compact',
  maximumFractionDigits: 1,
});

/** All amounts in the app are integer cents. */
export function formatMoney(cents: number, options: { compact?: boolean } = {}): string {
  return (options.compact ? compact : full).format(cents / 100);
}

/** Reads "1 250,50", "1,250.50" or "1250.5" as cents; null when it is not a positive amount. */
export function parseMoney(text: string): number | null {
  let value = text.replace(/[\s€']/g, '');
  if (!/^\d[\d.,]*$/.test(value)) return null;
  const lastSeparator = Math.max(value.lastIndexOf('.'), value.lastIndexOf(','));
  // A trailing group of three digits is a thousands group, not a fraction.
  const hasFraction = lastSeparator >= 0 && value.length - lastSeparator - 1 <= 2;
  if (hasFraction) {
    const whole = value.slice(0, lastSeparator).replace(/[.,]/g, '');
    value = `${whole}.${value.slice(lastSeparator + 1)}`;
  } else {
    value = value.replace(/[.,]/g, '');
  }
  const cents = Math.round(Number(value) * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

export const centsToInput = (cents: number): string => (cents / 100).toFixed(2);

export interface PricedLine {
  quantity: number;
  unitPrice: number;
}

export const lineTotal = (line: PricedLine): number => line.quantity * line.unitPrice;

export const requestTotal = (lines: PricedLine[]): number =>
  lines.reduce((sum, line) => sum + lineTotal(line), 0);
