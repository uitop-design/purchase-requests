import { ORDER_STATUS_LABELS, ORDER_STATUSES } from '@purchase-requests/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { OrderStatusTag } from '../components/status';
import {
  cell,
  Empty,
  ErrorState,
  headCell,
  Loading,
  PageHeader,
  Panel,
  Tag,
} from '../components/ui';
import { api } from '../lib/api';
import { cn } from '../lib/cn';
import { formatDate, formatMoney } from '../lib/format';

export function OrdersPage() {
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? '';
  const query = useQuery({
    queryKey: ['orders', status],
    queryFn: () => api.orders(status),
    placeholderData: keepPreviousData,
  });
  if (query.error) return <ErrorState error={query.error} />;
  if (!query.data) return <Loading />;

  return (
    <>
      <PageHeader title="Orders" description="Orders come from approved requests, one for each." />
      <div className="mb-4 flex gap-1">
        {['', ...ORDER_STATUSES].map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={value === status}
            onClick={() => setParams(value ? { status: value } : {})}
            className={cn(
              'rounded-sm px-3 py-1.5 text-sm font-semibold',
              value === status ? 'bg-stone-900 text-white' : 'text-stone-600 hover:bg-stone-200',
            )}
          >
            {value ? ORDER_STATUS_LABELS[value as keyof typeof ORDER_STATUS_LABELS] : 'All'}
          </button>
        ))}
      </div>
      <Panel>
        {query.data.length === 0 ? (
          <Empty>No orders with this status.</Empty>
        ) : (
          <table className="w-full">
            <thead className="border-b border-stone-300 bg-stone-50">
              <tr>
                <th className={headCell}>Order</th>
                <th className={headCell}>Supplier</th>
                <th className={headCell}>Department</th>
                <th className={headCell}>Expected</th>
                <th className={headCell}>Status</th>
                <th className={`${headCell} text-right`}>Received</th>
                <th className={`${headCell} text-right`}>Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {query.data.map((order) => (
                <tr key={order.id} className="hover:bg-stone-50">
                  <td className={cell}>
                    <Link
                      to={`/orders/${order.id}`}
                      className="font-semibold hover:text-orange-700 hover:underline"
                    >
                      {order.number}
                    </Link>
                    <div className="text-xs text-stone-500">{order.request.title}</div>
                  </td>
                  <td className={cell}>{order.supplier.name}</td>
                  <td className={cell}>{order.department.name}</td>
                  <td className={`${cell} whitespace-nowrap`}>
                    {formatDate(order.expectedDate, true)}
                    {order.overdue && (
                      <div className="mt-1">
                        <Tag tone="red">Overdue</Tag>
                      </div>
                    )}
                  </td>
                  <td className={cell}>
                    <OrderStatusTag status={order.status} />
                  </td>
                  <td className={`${cell} tabular text-right`}>
                    {formatMoney(order.receivedValue)}
                  </td>
                  <td className={`${cell} tabular text-right font-semibold`}>
                    {formatMoney(order.total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </>
  );
}
