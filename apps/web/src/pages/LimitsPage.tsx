import {
  type LimitHealth,
  QUARTER_PATTERN,
  quarterLabel,
  shiftQuarter,
} from '@purchase-requests/shared';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useSearchParams } from 'react-router';
import { LimitBar, LimitLegend } from '../charts/LimitBar';
import { MoneyInput } from '../components/MoneyInput';
import {
  Button,
  cell,
  Dialog,
  ErrorState,
  Field,
  headCell,
  Loading,
  PageHeader,
  Panel,
  Tag,
  type Tone,
} from '../components/ui';
import { api, type DepartmentUsage } from '../lib/api';
import { formatMoney } from '../lib/format';
import { useLimits, useWrite } from '../lib/queries';
import { useSession } from '../lib/session';

const HEALTH: Record<LimitHealth, { tone: Tone; label: string }> = {
  OK: { tone: 'green', label: 'Within limit' },
  TIGHT: { tone: 'amber', label: 'Nearly used up' },
  OVER: { tone: 'red', label: 'Over limit' },
};

function LimitDialog({
  usage,
  quarter,
  onClose,
}: {
  usage: DepartmentUsage;
  quarter: string;
  onClose: () => void;
}) {
  const [amount, setAmount] = useState<number | null>(usage.limit);
  const save = useWrite(
    (value: number) => api.saveLimit(usage.department.id, { quarter, amount: value }),
    onClose,
  );
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (amount !== null) save.mutate(amount);
  };
  return (
    <Dialog title={`${usage.department.name} limit, ${quarterLabel(quarter)}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field
          label="Limit, €"
          className="w-56"
          hint={`${formatMoney(usage.spent + usage.reserved)} already spent or reserved`}
        >
          <MoneyInput value={amount} onChange={setAmount} autoFocus />
        </Field>
        <p className="text-sm text-stone-600">
          Requests already in approval keep their route. The new limit counts from the next
          submission.
        </p>
        {save.error && <ErrorState error={save.error} />}
        <div className="flex gap-2">
          <Button type="submit" variant="primary" disabled={amount === null || save.isPending}>
            Save limit
          </Button>
          <Button onClick={onClose}>Cancel</Button>
        </div>
      </form>
    </Dialog>
  );
}

export function LimitsPage() {
  const session = useSession();
  const [params, setParams] = useSearchParams();
  const requested = params.get('quarter') ?? '';
  const quarter = QUARTER_PATTERN.test(requested) ? requested : session.quarter;
  const [editing, setEditing] = useState<DepartmentUsage | null>(null);
  const query = useLimits(quarter);
  const canEdit = session.user.role === 'FINANCE' || session.user.role === 'DIRECTOR';
  const move = (offset: number) => setParams({ quarter: shiftQuarter(quarter, offset) });

  return (
    <>
      <PageHeader
        title="Department limits"
        description="Received goods are spent. Everything submitted and not yet delivered is reserved."
        actions={
          <>
            <Button size="icon" aria-label="Previous quarter" onClick={() => move(-1)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="w-24 text-center font-display text-lg font-bold">
              {quarterLabel(quarter)}
            </span>
            <Button size="icon" aria-label="Next quarter" onClick={() => move(1)}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </>
        }
      />
      {query.error && <ErrorState error={query.error} />}
      {!query.data && !query.error && <Loading />}
      {query.data && (
        <Panel title="All departments" aside={<LimitLegend />}>
          <div className="border-b border-stone-200 px-5 py-4">
            <LimitBar usage={query.data.total} height={20} />
            <p className="tabular mt-2 text-sm text-stone-600">
              {formatMoney(query.data.total.spent)} spent and{' '}
              {formatMoney(query.data.total.reserved)} reserved of{' '}
              {formatMoney(query.data.total.limit)}
            </p>
          </div>
          <table className="w-full">
            <thead className="border-b border-stone-200 bg-stone-50">
              <tr>
                <th className={headCell}>Department</th>
                <th className={`${headCell} w-64`}>Usage</th>
                <th className={`${headCell} text-right`}>Limit</th>
                <th className={`${headCell} text-right`}>Spent</th>
                <th className={`${headCell} text-right`}>Reserved</th>
                <th className={`${headCell} text-right`}>Available</th>
                {canEdit && <th className={headCell} />}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {query.data.departments.map((item) => (
                <tr key={item.department.id}>
                  <td className={cell}>
                    <span className="font-semibold">{item.department.name}</span>
                    <div className="text-xs text-stone-500">{item.managerName}</div>
                  </td>
                  <td className={cell}>
                    <LimitBar usage={item} height={10} />
                    <div className="mt-1.5 flex items-center justify-between text-xs text-stone-500">
                      <Tag tone={HEALTH[item.health].tone}>{HEALTH[item.health].label}</Tag>
                      {item.openRequests} open
                    </div>
                  </td>
                  <td className={`${cell} tabular text-right font-semibold`}>
                    {formatMoney(item.limit)}
                  </td>
                  <td className={`${cell} tabular text-right`}>{formatMoney(item.spent)}</td>
                  <td className={`${cell} tabular text-right`}>{formatMoney(item.reserved)}</td>
                  <td
                    className={`${cell} tabular text-right font-semibold ${item.available < 0 ? 'text-red-700' : ''}`}
                  >
                    {formatMoney(item.available)}
                  </td>
                  {canEdit && (
                    <td className={`${cell} text-right`}>
                      <Button size="sm" onClick={() => setEditing(item)}>
                        Change
                      </Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
      {editing && (
        <LimitDialog usage={editing} quarter={quarter} onClose={() => setEditing(null)} />
      )}
    </>
  );
}
