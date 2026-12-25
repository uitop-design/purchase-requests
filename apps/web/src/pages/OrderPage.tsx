import { useQuery } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { Link, useParams } from 'react-router';
import { OrderStatusTag } from '../components/status';
import {
  Button,
  cell,
  Dialog,
  Empty,
  ErrorState,
  Field,
  headCell,
  Input,
  Loading,
  PageHeader,
  Panel,
  Tag,
} from '../components/ui';
import { api, type OrderDetail } from '../lib/api';
import { formatDate, formatDateTime, formatMoney } from '../lib/format';
import { useWrite } from '../lib/queries';

function CloseDialog({ order, onClose }: { order: OrderDetail; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const close = useWrite(() => api.closeOrder(order.id, reason.trim()), onClose);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    close.mutate(undefined);
  };
  return (
    <Dialog title={`Close ${order.number} short`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-stone-700">
          {formatMoney(order.total - order.receivedValue)} has not been delivered. Closing the order
          gives this amount back to the {order.department.name} limit. No more deliveries can be
          booked afterwards.
        </p>
        <Field label="Reason">
          <Input value={reason} onChange={(event) => setReason(event.target.value)} />
        </Field>
        {close.error && <ErrorState error={close.error} />}
        <div className="flex gap-2">
          <Button type="submit" variant="danger" disabled={!reason.trim() || close.isPending}>
            Close order
          </Button>
          <Button onClick={onClose}>Keep open</Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Item table that doubles as the delivery form while something is still missing. */
function ItemsPanel({ order }: { order: OrderDetail }) {
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const receive = useWrite(
    () =>
      api.receive(order.id, {
        note,
        lines: Object.entries(quantities)
          .map(([itemId, value]) => ({ itemId, quantity: Number(value) }))
          .filter((line) => line.quantity > 0),
      }),
    () => {
      setQuantities({});
      setNote('');
    },
  );
  const editable = order.can.receive;
  const hasInput = Object.values(quantities).some((value) => Number(value) > 0);
  const fillAll = () =>
    setQuantities(
      Object.fromEntries(
        order.items
          .filter((item) => item.received < item.quantity)
          .map((item) => [item.id, String(item.quantity - item.received)]),
      ),
    );
  const submit = (event: FormEvent) => {
    event.preventDefault();
    receive.mutate(undefined);
  };

  return (
    <Panel
      title="Items"
      aside={
        editable && (
          <button
            type="button"
            onClick={fillAll}
            className="text-sm font-semibold text-orange-700 hover:underline"
          >
            Everything has arrived
          </button>
        )
      }
    >
      <form onSubmit={submit}>
        <table className="w-full">
          <thead className="border-b border-stone-200">
            <tr>
              <th className={headCell}>Description</th>
              <th className={`${headCell} text-right`}>Unit price</th>
              <th className={headCell}>Received</th>
              {editable && <th className={`${headCell} w-36`}>Arrived now</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-200">
            {order.items.map((item) => {
              const left = item.quantity - item.received;
              return (
                <tr key={item.id}>
                  <td className={cell}>{item.description}</td>
                  <td className={`${cell} tabular text-right`}>{formatMoney(item.unitPrice)}</td>
                  <td className={cell}>
                    <div className="tabular mb-1.5">
                      <span className="font-semibold">{item.received}</span> of {item.quantity}{' '}
                      {item.unit}
                    </div>
                    <svg
                      viewBox="0 0 100 6"
                      preserveAspectRatio="none"
                      className="block h-1.5 w-40"
                      aria-hidden="true"
                    >
                      <rect width={100} height={6} className="fill-stone-200" />
                      <rect
                        width={(item.received / item.quantity) * 100}
                        height={6}
                        className={left === 0 ? 'fill-green-700' : 'fill-orange-500'}
                      />
                    </svg>
                  </td>
                  {editable && (
                    <td className={cell}>
                      {left > 0 ? (
                        <Input
                          type="number"
                          min={0}
                          max={left}
                          step={1}
                          aria-label={`Arrived now: ${item.description}`}
                          placeholder={`max. ${left}`}
                          value={quantities[item.id] ?? ''}
                          onChange={(event) =>
                            setQuantities((current) => ({
                              ...current,
                              [item.id]: event.target.value,
                            }))
                          }
                        />
                      ) : (
                        <span className="text-stone-500">Complete</span>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
        {editable && (
          <div className="border-t border-stone-300 bg-stone-50 px-5 py-4">
            <div className="flex items-end gap-3">
              <Field label="Delivery note" className="flex-1">
                <Input
                  value={note}
                  maxLength={500}
                  placeholder="Damages, missing parts, delivery note number"
                  onChange={(event) => setNote(event.target.value)}
                />
              </Field>
              <Button type="submit" variant="primary" disabled={!hasInput || receive.isPending}>
                Book delivery
              </Button>
            </div>
            {receive.error && <ErrorState error={receive.error} />}
          </div>
        )}
      </form>
    </Panel>
  );
}

export function OrderPage() {
  const { id = '' } = useParams();
  const [closing, setClosing] = useState(false);
  const query = useQuery({ queryKey: ['order', id], queryFn: () => api.order(id) });
  if (query.error) return <ErrorState error={query.error} />;
  const order = query.data;
  if (!order) return <Loading />;
  const { supplier } = order;

  return (
    <>
      <PageHeader
        eyebrow={
          <>
            <Link to="/orders" className="hover:underline">
              Orders
            </Link>{' '}
            / {order.number}
          </>
        }
        title={order.request.title}
        description={
          <span className="flex items-center gap-3">
            <OrderStatusTag status={order.status} />
            {order.overdue && <Tag tone="red">Overdue</Tag>}
            Placed on {formatDate(order.createdAt, true)} by {order.createdBy}
          </span>
        }
        actions={order.can.close && <Button onClick={() => setClosing(true)}>Close short</Button>}
      />
      <div className="grid grid-cols-[1fr_340px] items-start gap-6">
        <div className="space-y-6">
          <ItemsPanel order={order} />
          <Panel title="Deliveries">
            {order.receipts.length === 0 && <Empty>Nothing has arrived yet.</Empty>}
            <ul className="divide-y divide-stone-200">
              {order.receipts.map((receipt) => (
                <li key={receipt.id} className="px-5 py-4 text-sm">
                  <div className="flex justify-between">
                    <span>
                      <span className="font-semibold">{formatDateTime(receipt.receivedAt)}</span>,
                      booked by {receipt.receivedBy}
                    </span>
                    <span className="tabular font-semibold">{formatMoney(receipt.value)}</span>
                  </div>
                  <ul className="mt-1.5 text-stone-600">
                    {receipt.lines.map((line) => (
                      <li key={line.itemId}>
                        {line.quantity} {line.unit} {line.description}
                      </li>
                    ))}
                  </ul>
                  {receipt.note && (
                    <p className="mt-2 border-l-2 border-stone-300 pl-3">{receipt.note}</p>
                  )}
                </li>
              ))}
            </ul>
          </Panel>
        </div>
        <Panel title="Summary">
          <dl className="divide-y divide-stone-200 text-sm">
            {(
              [
                ['Ordered', formatMoney(order.total)],
                ['Received', formatMoney(order.receivedValue)],
                ['Expected', formatDate(order.expectedDate, true)],
                ['Payment', `within ${supplier.paymentDays} days`],
                ['Supplier', supplier.name],
                ['Contact', supplier.contactName || '–'],
                ['Requester', `${order.requester.name}, ${order.department.name}`],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 px-5 py-2.5">
                <dt className="text-stone-500">{label}</dt>
                <dd className="tabular text-right font-semibold">{value}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-4 px-5 py-2.5">
              <dt className="text-stone-500">Request</dt>
              <dd>
                <Link
                  to={`/requests/${order.request.id}`}
                  className="font-semibold text-orange-700 underline"
                >
                  {order.request.number}
                </Link>
              </dd>
            </div>
          </dl>
        </Panel>
      </div>
      {closing && <CloseDialog order={order} onClose={() => setClosing(false)} />}
    </>
  );
}
