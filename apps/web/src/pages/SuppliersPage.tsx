import type { SaveSupplierInput } from '@purchase-requests/shared';
import { Plus } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Link } from 'react-router';
import {
  Button,
  cell,
  Dialog,
  ErrorState,
  Field,
  headCell,
  Input,
  Loading,
  PageHeader,
  Panel,
  Tag,
} from '../components/ui';
import { api, type Supplier } from '../lib/api';
import { formatMoney } from '../lib/format';
import { useSuppliers, useWrite } from '../lib/queries';
import { useSession } from '../lib/session';

const BLANK: SaveSupplierInput = {
  name: '',
  category: '',
  contactName: '',
  email: '',
  paymentDays: 30,
  active: true,
};

function SupplierDialog({ supplier, onClose }: { supplier?: Supplier; onClose: () => void }) {
  const [form, setForm] = useState<SaveSupplierInput>(() => {
    if (!supplier) return BLANK;
    const { name, category, contactName, email, paymentDays, active } = supplier;
    return { name, category, contactName, email, paymentDays, active };
  });
  const set = (patch: Partial<SaveSupplierInput>) =>
    setForm((current) => ({ ...current, ...patch }));
  const save = useWrite(
    () => (supplier ? api.updateSupplier(supplier.id, form) : api.createSupplier(form)),
    onClose,
  );
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(undefined);
  };
  return (
    <Dialog title={supplier ? supplier.name : 'New supplier'} onClose={onClose}>
      <form onSubmit={submit} className="grid grid-cols-2 gap-4">
        <Field label="Name" className="col-span-2">
          <Input
            required
            autoFocus
            value={form.name}
            onChange={(event) => set({ name: event.target.value })}
          />
        </Field>
        <Field label="Category">
          <Input
            required
            value={form.category}
            onChange={(event) => set({ category: event.target.value })}
          />
        </Field>
        <Field label="Payment, days">
          <Input
            type="number"
            required
            min={0}
            max={180}
            value={form.paymentDays}
            onChange={(event) => set({ paymentDays: Number(event.target.value) })}
          />
        </Field>
        <Field label="Contact">
          <Input
            value={form.contactName}
            onChange={(event) => set({ contactName: event.target.value })}
          />
        </Field>
        <Field label="Email">
          <Input
            type="email"
            value={form.email}
            onChange={(event) => set({ email: event.target.value })}
          />
        </Field>
        <label className="col-span-2 flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="h-4 w-4 accent-orange-700"
            checked={form.active}
            onChange={(event) => set({ active: event.target.checked })}
          />
          Active, can be picked in new requests
        </label>
        {save.error && (
          <div className="col-span-2">
            <ErrorState error={save.error} />
          </div>
        )}
        <div className="col-span-2 flex gap-2">
          <Button type="submit" variant="primary" disabled={save.isPending}>
            Save supplier
          </Button>
          <Button onClick={onClose}>Cancel</Button>
        </div>
      </form>
    </Dialog>
  );
}

export function SuppliersPage() {
  const { user } = useSession();
  const query = useSuppliers();
  const [editing, setEditing] = useState<Supplier | 'new' | null>(null);
  if (query.error) return <ErrorState error={query.error} />;
  if (!query.data) return <Loading />;
  const canEdit = user.role === 'BUYER';
  const active = query.data.filter((item) => item.active).length;

  return (
    <>
      <PageHeader
        title="Suppliers"
        description={`${active} active, ${query.data.length - active} inactive`}
        actions={
          canEdit && (
            <Button onClick={() => setEditing('new')}>
              <Plus className="h-4 w-4" /> Add supplier
            </Button>
          )
        }
      />
      <Panel>
        <table className="w-full">
          <thead className="border-b border-stone-300 bg-stone-50">
            <tr>
              <th className={headCell}>Supplier</th>
              <th className={headCell}>Contact</th>
              <th className={headCell}>Payment</th>
              <th className={`${headCell} text-right`}>Orders</th>
              <th className={`${headCell} text-right`}>Open requests</th>
              <th className={`${headCell} text-right`}>Goods received</th>
              {canEdit && <th className={headCell} />}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-200">
            {query.data.map((item) => (
              <tr key={item.id}>
                <td className={cell}>
                  <Link
                    to={`/requests?supplierId=${item.id}`}
                    className="mr-2 font-semibold hover:text-orange-700 hover:underline"
                  >
                    {item.name}
                  </Link>
                  {!item.active && <Tag>Inactive</Tag>}
                  <div className="text-xs text-stone-500">{item.category}</div>
                </td>
                <td className={cell}>
                  {item.contactName || '–'}
                  <div className="text-xs text-stone-500">{item.email}</div>
                </td>
                <td className={cell}>{item.paymentDays} days</td>
                <td className={`${cell} tabular text-right`}>{item.orderCount}</td>
                <td className={`${cell} tabular text-right`}>{item.openRequests}</td>
                <td className={`${cell} tabular text-right font-semibold`}>
                  {formatMoney(item.receivedValue)}
                </td>
                {canEdit && (
                  <td className={`${cell} text-right`}>
                    <Button size="sm" onClick={() => setEditing(item)}>
                      Edit
                    </Button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
      {editing && (
        <SupplierDialog
          supplier={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}
