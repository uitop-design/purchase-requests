import { quarterLabel, quarterRange } from '@purchase-requests/shared';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { LimitBar, LimitLegend } from '../charts/LimitBar';
import { MonthsChart } from '../charts/MonthsChart';
import { ErrorState, Loading, PageHeader, Panel } from '../components/ui';
import { api } from '../lib/api';
import { daysBetween, formatDate, formatDateTime, formatMoney } from '../lib/format';
import { useSession } from '../lib/session';
import { EVENT_TEXT } from '../requests/events';

function Figure({
  label,
  value,
  note,
  to,
}: {
  label: string;
  value: string;
  note: string;
  to: string;
}) {
  return (
    <Link to={to} className="group block px-5 py-4 hover:bg-stone-50">
      <div className="text-sm text-stone-600 group-hover:underline">{label}</div>
      <div className="tabular mt-1 text-3xl font-bold tracking-tight">{value}</div>
      <div className="mt-1 text-xs text-stone-500">{note}</div>
    </Link>
  );
}

export function OverviewPage() {
  const { today } = useSession();
  const query = useQuery({ queryKey: ['overview'], queryFn: api.overview });
  if (query.error) return <ErrorState error={query.error} />;
  if (!query.data) return <Loading />;
  const { limits, pipeline, waitingByStage, months, recent } = query.data;
  const daysLeft = daysBetween(today, quarterRange(limits.quarter).end);

  return (
    <>
      <PageHeader
        title="Overview"
        description={`${formatDate(today, true)}, ${daysLeft} days left in ${quarterLabel(limits.quarter)}`}
      />
      <Panel className="mb-6 grid grid-cols-4 divide-x divide-stone-200">
        <Figure
          to="/requests?status=PENDING"
          label="In approval"
          value={String(pipeline.pending.count)}
          note={`${formatMoney(pipeline.pending.value)} in total`}
        />
        <Figure
          to="/requests?status=APPROVED"
          label="Approved, to be ordered"
          value={String(pipeline.toOrder.count)}
          note={`${formatMoney(pipeline.toOrder.value)} in total`}
        />
        <Figure
          to="/orders"
          label="Orders in delivery"
          value={String(pipeline.inDelivery.count)}
          note={
            pipeline.inDelivery.overdue > 0
              ? `${pipeline.inDelivery.overdue} past the expected date`
              : 'All within the expected date'
          }
        />
        <Figure
          to="/approvals"
          label="Average time to approval"
          value={pipeline.approvalDays === null ? '–' : `${pipeline.approvalDays.toFixed(1)} days`}
          note="Approved in the last 90 days"
        />
      </Panel>

      <div className="grid grid-cols-5 gap-6">
        <Panel
          className="col-span-3"
          title={`Department limits, ${quarterLabel(limits.quarter)}`}
          aside={<LimitLegend />}
        >
          <ul className="space-y-4 px-5 py-4">
            {limits.departments.map((item) => (
              <li key={item.department.id}>
                <div className="mb-1.5 flex items-baseline justify-between text-sm">
                  <span className="font-semibold">{item.department.name}</span>
                  <span className="tabular text-stone-600">
                    {item.health === 'OVER' ? (
                      <span className="font-semibold text-red-700">
                        {formatMoney(-item.available)} over
                      </span>
                    ) : (
                      `${formatMoney(item.available)} left`
                    )}{' '}
                    of {formatMoney(item.limit)}
                  </span>
                </div>
                <LimitBar usage={item} />
              </li>
            ))}
          </ul>
        </Panel>

        <Panel className="col-span-2 flex flex-col" title="Waiting for a signature">
          <ul className="grid flex-1 divide-y divide-stone-200">
            {waitingByStage.map((item) => (
              <li
                key={item.stage}
                className="flex items-center justify-between px-5 py-3.5 text-sm"
              >
                <span className="font-semibold">{item.label}</span>
                <span className="tabular text-right">
                  {item.count} {item.count === 1 ? 'request' : 'requests'}
                  <span className="block text-xs text-stone-500">{formatMoney(item.value)}</span>
                </span>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel
          className="col-span-3"
          title="Approved and received"
          aside={
            <span className="inline-flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 bg-orange-300" /> Approved requests
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 bg-stone-800" /> Goods received
              </span>
            </span>
          }
        >
          <div className="px-5 py-4">
            <MonthsChart months={months} />
          </div>
        </Panel>

        <Panel className="col-span-2" title="Latest activity">
          <ul className="divide-y divide-stone-200">
            {recent.map((event) => (
              <li key={event.id} className="px-5 py-2.5 text-sm">
                <div className="flex justify-between gap-3">
                  <span>
                    <span className="font-semibold">{event.actor}</span> {EVENT_TEXT[event.type]}
                  </span>
                  <span className="shrink-0 text-xs text-stone-500">
                    {formatDateTime(event.createdAt)}
                  </span>
                </div>
                <Link
                  to={`/requests/${event.request.id}`}
                  className="block truncate text-stone-600 hover:text-orange-700 hover:underline"
                >
                  {event.request.number} {event.request.title}
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}
