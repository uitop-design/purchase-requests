import { quarterLabel } from '@purchase-requests/shared';
import { useQuery } from '@tanstack/react-query';
import { PackageCheck, Pencil, Send } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { LimitBar } from '../charts/LimitBar';
import { OrderStatusTag, RequestStatusTag } from '../components/status';
import {
  Button,
  buttonClass,
  cell,
  ErrorState,
  headCell,
  Loading,
  PageHeader,
  Panel,
  Tag,
} from '../components/ui';
import { api, type RequestDetail } from '../lib/api';
import { formatDate, formatMoney } from '../lib/format';
import { useLimits, useWrite } from '../lib/queries';
import { ApprovalTrail } from '../requests/ApprovalTrail';
import { DecisionForm } from '../requests/DecisionForm';
import { History } from '../requests/History';
import { PlaceOrderDialog } from '../requests/PlaceOrderDialog';

function Items({ request }: { request: RequestDetail }) {
  const showReceived = request.order !== null;
  return (
    <Panel title="Items">
      <table className="w-full">
        <thead className="border-b border-stone-200">
          <tr>
            <th className={headCell}>Description</th>
            <th className={`${headCell} text-right`}>Quantity</th>
            {showReceived && <th className={`${headCell} text-right`}>Received</th>}
            <th className={`${headCell} text-right`}>Unit price</th>
            <th className={`${headCell} text-right`}>Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-200">
          {request.items.map((item) => (
            <tr key={item.id}>
              <td className={cell}>{item.description}</td>
              <td className={`${cell} tabular text-right whitespace-nowrap`}>
                {item.quantity} {item.unit}
              </td>
              {showReceived && <td className={`${cell} tabular text-right`}>{item.received}</td>}
              <td className={`${cell} tabular text-right`}>{formatMoney(item.unitPrice)}</td>
              <td className={`${cell} tabular text-right font-semibold`}>
                {formatMoney(item.total)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t-2 border-stone-900">
          <tr>
            <td colSpan={showReceived ? 4 : 3} className={`${cell} font-semibold`}>
              Total
            </td>
            <td className={`${cell} tabular text-right text-lg font-bold`}>
              {formatMoney(request.total)}
            </td>
          </tr>
        </tfoot>
      </table>
    </Panel>
  );
}

function LimitPanel({ request, quarter }: { request: RequestDetail; quarter: string }) {
  const usage = useLimits(quarter).data?.departments.find(
    (item) => item.department.id === request.department.id,
  );
  if (!usage) return null;
  return (
    <Panel title={`${request.department.name} limit`} aside={quarterLabel(quarter)}>
      <div className="px-5 py-4">
        <LimitBar usage={usage} />
        <dl className="tabular mt-3 grid grid-cols-3 text-sm">
          <div>
            <dt className="text-xs text-stone-500">Spent</dt>
            <dd className="font-semibold">{formatMoney(usage.spent)}</dd>
          </div>
          <div>
            <dt className="text-xs text-stone-500">Reserved</dt>
            <dd className="font-semibold">{formatMoney(usage.reserved)}</dd>
          </div>
          <div>
            <dt className="text-xs text-stone-500">Available</dt>
            <dd className={`font-semibold ${usage.available < 0 ? 'text-red-700' : ''}`}>
              {formatMoney(usage.available)}
            </dd>
          </div>
        </dl>
      </div>
    </Panel>
  );
}

export function RequestPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [ordering, setOrdering] = useState(false);
  const query = useQuery({ queryKey: ['request', id], queryFn: () => api.request(id) });
  const submit = useWrite(() => api.submitRequest(id));
  const cancel = useWrite(() => api.cancelRequest(id));
  const remove = useWrite(
    () => api.deleteRequest(id),
    () => navigate('/requests'),
  );

  if (query.error) return <ErrorState error={query.error} />;
  const request = query.data;
  if (!request) return <Loading />;
  const { can, order } = request;
  const error = submit.error ?? cancel.error ?? remove.error;

  return (
    <>
      <PageHeader
        eyebrow={
          <>
            <Link to="/requests" className="hover:underline">
              Requests
            </Link>{' '}
            / {request.number}
          </>
        }
        title={request.title}
        description={
          <span className="flex items-center gap-3">
            <RequestStatusTag status={request.status} />
            {request.overLimit && <Tag tone="red">Over limit</Tag>}
            {request.requester.name}, {request.department.name}
          </span>
        }
        actions={
          <>
            {request.status === 'DRAFT' && can.edit && (
              <Button
                variant="ghost"
                onClick={() => window.confirm('Delete this draft?') && remove.mutate(undefined)}
              >
                Delete draft
              </Button>
            )}
            {request.status !== 'DRAFT' && can.cancel && (
              <Button
                variant="ghost"
                onClick={() =>
                  window.confirm('Cancel this request? This cannot be undone.') &&
                  cancel.mutate(undefined)
                }
              >
                Cancel request
              </Button>
            )}
            {can.edit && (
              <Link to={`/requests/${id}/edit`} className={buttonClass()}>
                <Pencil className="h-4 w-4" /> Edit
              </Link>
            )}
            {can.submit && (
              <Button
                variant="primary"
                disabled={submit.isPending}
                onClick={() => submit.mutate(undefined)}
              >
                <Send className="h-4 w-4" /> Submit for approval
              </Button>
            )}
            {can.order && (
              <Button variant="primary" onClick={() => setOrdering(true)}>
                <PackageCheck className="h-4 w-4" /> Place order
              </Button>
            )}
          </>
        }
      />
      {error && <ErrorState error={error} />}

      <div className="grid grid-cols-[1fr_400px] items-start gap-6">
        <div className="space-y-6">
          <Panel>
            <p className="px-5 pt-4 pb-3 leading-relaxed whitespace-pre-line">
              {request.justification}
            </p>
            <dl className="grid grid-cols-3 gap-4 border-t border-stone-200 px-5 py-3.5 text-sm">
              <div>
                <dt className="text-xs text-stone-500">Supplier</dt>
                <dd className="font-semibold">{request.supplier.name}</dd>
                {!request.supplier.active && <dd className="text-xs text-red-700">Inactive</dd>}
              </div>
              <div>
                <dt className="text-xs text-stone-500">Needed by</dt>
                <dd className="font-semibold">{formatDate(request.neededBy, true)}</dd>
              </div>
              <div>
                <dt className="text-xs text-stone-500">Order</dt>
                <dd className="font-semibold">
                  {order ? (
                    <span className="flex items-center gap-2">
                      <Link to={`/orders/${order.id}`} className="text-orange-700 underline">
                        {order.number}
                      </Link>
                      <OrderStatusTag status={order.status} />
                    </span>
                  ) : (
                    'Not placed'
                  )}
                </dd>
              </div>
            </dl>
          </Panel>
          <Items request={request} />
          <History request={request} />
        </div>

        <div className="space-y-6">
          {can.decide && (
            <Panel title="Your decision" className="border-t-4 border-t-orange-700">
              <div className="px-5 py-4">
                <DecisionForm requestId={id} />
              </div>
            </Panel>
          )}
          <Panel title="Approval">
            {request.steps.length > 0 ? (
              <ApprovalTrail steps={request.steps} />
            ) : (
              <p className="px-5 py-4 text-sm text-stone-600">
                The approval route is set when the request is submitted.
              </p>
            )}
          </Panel>
          {request.quarter && <LimitPanel request={request} quarter={request.quarter} />}
        </div>
      </div>
      {ordering && <PlaceOrderDialog request={request} onClose={() => setOrdering(false)} />}
    </>
  );
}
