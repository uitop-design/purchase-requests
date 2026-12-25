import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button, Dialog, ErrorState, Field, Input } from '../components/ui';
import { api, type RequestDetail } from '../lib/api';
import { formatDate, formatMoney } from '../lib/format';
import { useWrite } from '../lib/queries';
import { useSession } from '../lib/session';

export function PlaceOrderDialog({
  request,
  onClose,
}: {
  request: RequestDetail;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const { today } = useSession();
  const tooLate = request.neededBy < today;
  const [expected, setExpected] = useState(tooLate ? today : request.neededBy);
  const place = useWrite(
    () => api.placeOrder(request.id, expected),
    (order) => navigate(`/orders/${order.id}`),
  );
  const submit = (event: FormEvent) => {
    event.preventDefault();
    place.mutate(undefined);
  };
  return (
    <Dialog title="Place order" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-stone-700">
          {request.items.length} {request.items.length === 1 ? 'item' : 'items'} for{' '}
          {formatMoney(request.total)} from {request.supplier.name}, payment within{' '}
          {request.supplier.paymentDays} days. Once ordered, the request can no longer be cancelled.
        </p>
        <Field
          label="Expected delivery"
          hint={`Needed by ${formatDate(request.neededBy, true)}`}
          className="w-56"
        >
          <Input
            type="date"
            min={today}
            value={expected}
            onChange={(event) => setExpected(event.target.value)}
          />
        </Field>
        {place.error && <ErrorState error={place.error} />}
        <div className="flex gap-2">
          <Button type="submit" variant="primary" disabled={!expected || place.isPending}>
            Place order
          </Button>
          <Button onClick={onClose}>Cancel</Button>
        </div>
      </form>
    </Dialog>
  );
}
