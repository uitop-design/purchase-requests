/** Quarters are written as "2026-Q4", so they also sort as plain strings. */
export const QUARTER_PATTERN = /^\d{4}-Q[1-4]$/;

export function quarterOf(isoDate: string): string {
  const [year, month] = isoDate.split('-');
  return `${year}-Q${Math.ceil(Number(month) / 3)}`;
}

function parse(quarter: string): { year: number; index: number } {
  return { year: Number(quarter.slice(0, 4)), index: Number(quarter.slice(6)) - 1 };
}

export function shiftQuarter(quarter: string, offset: number): string {
  const { year, index } = parse(quarter);
  const absolute = year * 4 + index + offset;
  return `${Math.floor(absolute / 4)}-Q${(absolute % 4) + 1}`;
}

export function quarterLabel(quarter: string): string {
  const { year, index } = parse(quarter);
  return `Q${index + 1} ${year}`;
}

/** First and last calendar day of the quarter, both inclusive. */
export function quarterRange(quarter: string): { start: string; end: string } {
  const { year, index } = parse(quarter);
  const iso = (date: Date) => date.toISOString().slice(0, 10);
  return {
    start: iso(new Date(Date.UTC(year, index * 3, 1))),
    end: iso(new Date(Date.UTC(year, index * 3 + 3, 0))),
  };
}
