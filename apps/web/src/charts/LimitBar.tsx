import type { LimitUsage } from '@purchase-requests/shared';
import { formatMoney } from '../lib/format';

const W = 400;

/** Spent and reserved against the limit; the limit mark moves left when it is exceeded. */
export function LimitBar({ usage, height = 14 }: { usage: LimitUsage; height?: number }) {
  const { limit, spent, reserved } = usage;
  const scale = W / Math.max(limit, spent + reserved, 1);
  const over = spent + reserved > limit;
  const label = `${formatMoney(spent)} spent, ${formatMoney(reserved)} reserved of ${formatMoney(limit)}`;
  return (
    <svg
      viewBox={`0 0 ${W} ${height}`}
      preserveAspectRatio="none"
      className="block w-full"
      style={{ height }}
      role="img"
      aria-label={label}
    >
      <title>{label}</title>
      <rect width={W} height={height} className="fill-stone-200" />
      <rect width={spent * scale} height={height} className="fill-stone-800" />
      <rect
        x={spent * scale}
        width={reserved * scale}
        height={height}
        className={over ? 'fill-red-500' : 'fill-orange-500'}
      />
      {over && <rect x={limit * scale - 1} width={3} height={height} className="fill-white" />}
    </svg>
  );
}

export function LimitLegend() {
  return (
    <span className="inline-flex items-center gap-4">
      {[
        ['bg-stone-800', 'Spent'],
        ['bg-orange-500', 'Reserved'],
        ['bg-stone-200', 'Available'],
      ].map(([color, label]) => (
        <span key={label} className="inline-flex items-center gap-1.5">
          <span className={`h-2.5 w-2.5 ${color}`} />
          {label}
        </span>
      ))}
    </span>
  );
}
