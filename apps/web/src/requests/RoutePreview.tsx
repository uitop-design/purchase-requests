import { approvalRoute, type LimitUsage, STAGE_LABELS } from '@purchase-requests/shared';
import { formatMoney } from '../lib/format';

/** What will happen on submission, worked out with the same rules as in the API. */
export function RoutePreview({ total, usage }: { total: number; usage: LimitUsage }) {
  const overLimit = total > usage.available;
  const route = approvalRoute(total, overLimit);
  return (
    <div className="space-y-4 px-5 py-4 text-sm">
      <dl className="space-y-1.5">
        <div className="flex justify-between">
          <dt className="text-stone-600">Available this quarter</dt>
          <dd className="tabular font-semibold">{formatMoney(usage.available)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-stone-600">This request</dt>
          <dd className="tabular font-semibold">{formatMoney(total)}</dd>
        </div>
        <div className="flex justify-between border-t border-stone-200 pt-1.5">
          <dt className="text-stone-600">Left afterwards</dt>
          <dd className={`tabular font-bold ${overLimit ? 'text-red-700' : ''}`}>
            {formatMoney(usage.available - total)}
          </dd>
        </div>
      </dl>
      <div>
        <h3 className="mb-2 font-semibold">Signatures needed</h3>
        <ol className="space-y-1.5">
          {route.map((stage, index) => (
            <li key={stage} className="flex items-center gap-2.5">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-stone-900 text-xs font-bold text-white">
                {index + 1}
              </span>
              {STAGE_LABELS[stage]}
            </li>
          ))}
        </ol>
      </div>
      {overLimit && (
        <p className="border-l-4 border-red-700 bg-red-50 px-3 py-2 text-red-800">
          The request does not fit into the department limit, so all three signatures are required.
        </p>
      )}
    </div>
  );
}
