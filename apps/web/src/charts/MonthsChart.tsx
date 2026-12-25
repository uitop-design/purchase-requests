import type { Overview } from '../lib/api';
import { formatMoney } from '../lib/format';

const W = 720;
const H = 340;
const PAD = { top: 14, right: 4, bottom: 28, left: 52 };

const monthName = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-GB', {
    month: 'short',
    timeZone: 'UTC',
  });

/** Rounds up to 1, 2, 2.5 or 5 times a power of ten, so the grid lands on readable values. */
function niceStep(value: number): number {
  const power = 10 ** Math.floor(Math.log10(value));
  const factor = [1, 2, 2.5, 5, 10].find((item) => item * power >= value) ?? 10;
  return factor * power;
}

/** Approved requests as bars, goods received as a line on the same scale. */
export function MonthsChart({ months }: { months: Overview['months'] }) {
  const max = Math.max(...months.flatMap((item) => [item.approved, item.received]), 100_00);
  const step = niceStep(max / 4);
  const top = Math.ceil(max / step) * step;
  const ticks = Array.from({ length: top / step + 1 }, (_, index) => index * step);
  const slot = (W - PAD.left - PAD.right) / months.length;
  const x = (index: number) => PAD.left + slot * (index + 0.5);
  const y = (value: number) => PAD.top + (1 - value / top) * (H - PAD.top - PAD.bottom);
  const bar = slot * 0.46;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full"
      role="img"
      aria-label="Approved requests and received goods by month"
    >
      {ticks.map((tick) => (
        <g key={tick}>
          <line
            x1={PAD.left}
            x2={W - PAD.right}
            y1={y(tick)}
            y2={y(tick)}
            className={tick === 0 ? 'stroke-stone-400' : 'stroke-stone-200'}
          />
          <text
            x={PAD.left - 8}
            y={y(tick) + 4}
            textAnchor="end"
            className="fill-stone-500 text-[11px]"
          >
            {formatMoney(tick, { compact: true })}
          </text>
        </g>
      ))}
      {months.map((item, index) => (
        <g key={item.month}>
          <title>
            {`${monthName(item.month)}: ${formatMoney(item.approved)} approved, ${formatMoney(item.received)} received`}
          </title>
          <rect
            x={x(index) - bar / 2}
            y={y(item.approved)}
            width={bar}
            height={y(0) - y(item.approved)}
            className="fill-orange-300"
          />
          <text x={x(index)} y={H - 8} textAnchor="middle" className="fill-stone-600 text-[12px]">
            {monthName(item.month)}
          </text>
        </g>
      ))}
      <polyline
        points={months.map((item, index) => `${x(index)},${y(item.received)}`).join(' ')}
        className="fill-none stroke-stone-800"
        strokeWidth={2}
      />
      {months.map((item, index) => (
        <circle
          key={item.month}
          cx={x(index)}
          cy={y(item.received)}
          r={4}
          className="fill-stone-800 stroke-white"
          strokeWidth={1.5}
        />
      ))}
    </svg>
  );
}
