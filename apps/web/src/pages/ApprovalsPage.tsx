import { STAGE_LABELS } from '@purchase-requests/shared';
import { Link } from 'react-router';
import { LimitBar } from '../charts/LimitBar';
import { RequestStatusTag } from '../components/status';
import { Empty, ErrorState, Loading, PageHeader, Panel, Tag } from '../components/ui';
import type { ApprovalsOverview } from '../lib/api';
import { formatDate, formatDateTime, formatMoney, relativeDay } from '../lib/format';
import { useApprovals } from '../lib/queries';
import { useSession } from '../lib/session';
import { DecisionForm } from '../requests/DecisionForm';

function WaitingCard({ request }: { request: ApprovalsOverview['waiting'][number] }) {
  const { today } = useSession();
  const { usage } = request;
  return (
    <Panel className="grid grid-cols-[1fr_400px]">
      <div className="px-6 py-5">
        <div className="mb-2 flex items-center gap-2 text-sm text-stone-500">
          {request.number}
          {request.waitingFor && <Tag tone="amber">{STAGE_LABELS[request.waitingFor]}</Tag>}
          {request.overLimit && <Tag tone="red">Over limit</Tag>}
        </div>
        <Link
          to={`/requests/${request.id}`}
          className="font-display text-xl font-bold hover:text-orange-700 hover:underline"
        >
          {request.title}
        </Link>
        <p className="mt-2 text-sm leading-relaxed text-stone-700">{request.justification}</p>
        <p className="mt-3 text-sm text-stone-500">
          {request.requester.name}, {request.department.name}. {request.supplier.name}, needed by{' '}
          {formatDate(request.neededBy, true)}. Submitted{' '}
          {request.submittedAt && relativeDay(request.submittedAt, today)}.
        </p>
        {usage && (
          <div className="mt-4 max-w-md">
            <LimitBar usage={usage} height={8} />
            <p className="tabular mt-1.5 text-xs text-stone-600">
              {usage.available < 0
                ? `${request.department.name} is ${formatMoney(-usage.available)} over its limit with this request`
                : `${request.department.name} has ${formatMoney(usage.available)} left after this request`}
            </p>
          </div>
        )}
      </div>
      <div className="border-l border-stone-200 bg-stone-50 px-6 py-5">
        <div className="tabular mb-4 text-2xl font-bold">{formatMoney(request.total)}</div>
        <DecisionForm requestId={request.id} />
      </div>
    </Panel>
  );
}

const DECISIONS = { APPROVED: 'Approved', REJECTED: 'Rejected', RETURNED: 'Returned' };

export function ApprovalsPage() {
  const { user } = useSession();
  const query = useApprovals();
  if (query.error) return <ErrorState error={query.error} />;
  if (!query.data) return <Loading />;
  const { waiting, decided } = query.data;
  const value = waiting.reduce((sum, request) => sum + request.total, 0);

  return (
    <>
      <PageHeader
        title="Approvals"
        description={
          waiting.length > 0
            ? `${waiting.length} waiting for ${user.name}, ${formatMoney(value)} in total`
            : `Nothing is waiting for ${user.name}`
        }
      />
      <div className="space-y-5">
        {waiting.map((request) => (
          <WaitingCard key={request.id} request={request} />
        ))}
        {waiting.length === 0 && (
          <Panel>
            <Empty>
              Requests appear here when it is your turn to sign. Your own requests go to somebody
              else.
            </Empty>
          </Panel>
        )}
        {decided.length > 0 && (
          <Panel title="Your latest decisions">
            <ul className="divide-y divide-stone-200">
              {decided.map((item) => (
                <li key={item.stepId} className="flex items-center gap-6 px-5 py-3 text-sm">
                  <span className="w-28 shrink-0 text-stone-500">
                    {formatDateTime(item.decidedAt)}
                  </span>
                  <span className="w-20 shrink-0 font-semibold">{DECISIONS[item.decision]}</span>
                  <span className="min-w-0 flex-1">
                    <Link to={`/requests/${item.request.id}`} className="hover:underline">
                      {item.request.number} {item.request.title}
                    </Link>
                    {item.comment && (
                      <span className="block truncate text-stone-500">{item.comment}</span>
                    )}
                  </span>
                  <RequestStatusTag status={item.request.status} />
                  <span className="tabular w-28 text-right font-semibold">
                    {formatMoney(item.request.total)}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
    </>
  );
}
