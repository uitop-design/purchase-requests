import { REQUEST_STATUS_LABELS, REQUEST_STATUSES, STAGE_LABELS } from '@purchase-requests/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { RequestStatusTag } from '../components/status';
import {
  Button,
  cell,
  Empty,
  ErrorState,
  headCell,
  Input,
  Loading,
  PageHeader,
  Panel,
  Select,
  Tag,
} from '../components/ui';
import { api } from '../lib/api';
import { formatDate, formatMoney } from '../lib/format';
import { useSuppliers } from '../lib/queries';
import { useSession } from '../lib/session';

export function RequestsPage() {
  const { departments } = useSession();
  const suppliers = useSuppliers();
  const [params, setParams] = useSearchParams();
  const filters = Object.fromEntries(params);
  const query = useQuery({
    queryKey: ['requests', filters],
    queryFn: () => api.requests(filters),
    placeholderData: keepPreviousData,
  });

  const setFilter = (name: string, value: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(name, value);
        else next.delete(name);
        // Any change of filters starts from the first page again.
        if (name !== 'page') next.delete('page');
        return next;
      },
      { replace: name === 'q' },
    );
  const control = (name: string) => ({
    value: params.get(name) ?? '',
    onChange: (event: { target: { value: string } }) => setFilter(name, event.target.value),
  });

  const data = query.data;
  const pages = data ? Math.max(Math.ceil(data.total / data.pageSize), 1) : 1;

  return (
    <>
      <PageHeader
        title="Requests"
        description={
          data &&
          `${data.total} ${data.total === 1 ? 'request' : 'requests'}, ${formatMoney(data.value)} in total`
        }
      />
      <div className="mb-4 grid grid-cols-[1fr_180px_180px_200px_auto] items-center gap-3">
        <Input
          type="search"
          aria-label="Search"
          placeholder="Number, title, supplier or requester"
          {...control('q')}
        />
        <Select aria-label="Status" {...control('status')}>
          <option value="">All statuses</option>
          {REQUEST_STATUSES.map((status) => (
            <option key={status} value={status}>
              {REQUEST_STATUS_LABELS[status]}
            </option>
          ))}
        </Select>
        <Select aria-label="Department" {...control('departmentId')}>
          <option value="">All departments</option>
          {departments.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </Select>
        <Select aria-label="Supplier" {...control('supplierId')}>
          <option value="">All suppliers</option>
          {suppliers.data?.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </Select>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input
            type="checkbox"
            className="h-4 w-4 accent-orange-700"
            checked={params.get('mine') === 'true'}
            onChange={(event) => setFilter('mine', event.target.checked ? 'true' : '')}
          />
          Only mine
        </label>
      </div>
      {query.error && <ErrorState error={query.error} />}
      {!data && !query.error && <Loading />}
      {data && (
        <Panel>
          {data.items.length === 0 ? (
            <Empty>No requests match these filters.</Empty>
          ) : (
            <table className="w-full">
              <thead className="border-b border-stone-300 bg-stone-50">
                <tr>
                  <th className={headCell}>Request</th>
                  <th className={headCell}>Requester</th>
                  <th className={headCell}>Supplier</th>
                  <th className={headCell}>Needed by</th>
                  <th className={headCell}>Status</th>
                  <th className={`${headCell} text-right`}>Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {data.items.map((item) => (
                  <tr key={item.id} className="hover:bg-stone-50">
                    <td className={cell}>
                      <Link
                        to={`/requests/${item.id}`}
                        className="font-semibold hover:text-orange-700 hover:underline"
                      >
                        {item.title}
                      </Link>
                      <div className="text-xs text-stone-500">
                        {item.number}, {formatDate(item.createdAt)}
                      </div>
                    </td>
                    <td className={cell}>
                      {item.requester.name}
                      <div className="text-xs text-stone-500">{item.department.name}</div>
                    </td>
                    <td className={cell}>{item.supplier.name}</td>
                    <td className={`${cell} whitespace-nowrap`}>
                      {formatDate(item.neededBy, true)}
                    </td>
                    <td className={cell}>
                      <RequestStatusTag status={item.status} />
                      {item.waitingFor && (
                        <div className="mt-1 text-xs text-stone-500">
                          {STAGE_LABELS[item.waitingFor]}
                        </div>
                      )}
                    </td>
                    <td className={`${cell} tabular text-right font-semibold whitespace-nowrap`}>
                      {formatMoney(item.total)}
                      {item.overLimit && (
                        <div className="mt-1">
                          <Tag tone="red">Over limit</Tag>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {pages > 1 && (
            <footer className="flex items-center justify-between border-t border-stone-300 px-5 py-3 text-sm">
              <span className="text-stone-600">
                Page {data.page} of {pages}
              </span>
              <div className="flex gap-2">
                <Button
                  disabled={data.page <= 1}
                  onClick={() => setFilter('page', String(data.page - 1))}
                >
                  Previous
                </Button>
                <Button
                  disabled={data.page >= pages}
                  onClick={() => setFilter('page', String(data.page + 1))}
                >
                  Next
                </Button>
              </div>
            </footer>
          )}
        </Panel>
      )}
    </>
  );
}
