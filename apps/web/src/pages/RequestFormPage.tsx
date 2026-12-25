import {
  lineTotal,
  requestTotal,
  type SaveRequestInput,
  saveRequestSchema,
} from '@purchase-requests/shared';
import { useQuery } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { MoneyInput } from '../components/MoneyInput';
import {
  Button,
  ErrorState,
  Field,
  Input,
  Loading,
  PageHeader,
  Panel,
  Select,
  Textarea,
} from '../components/ui';
import { api, type RequestDetail } from '../lib/api';
import { formatMoney } from '../lib/format';
import { useLimits, useSuppliers, useWrite } from '../lib/queries';
import { useSession } from '../lib/session';
import { RoutePreview } from '../requests/RoutePreview';

interface Line {
  key: number;
  description: string;
  quantity: string;
  unit: string;
  unitPrice: number | null;
}

let lastKey = 0;
function newLine(line: Partial<Line> = {}): Line {
  lastKey += 1;
  return { key: lastKey, description: '', quantity: '1', unit: 'pcs', unitPrice: null, ...line };
}

const priced = (line: Line) => ({
  quantity: Number(line.quantity) || 0,
  unitPrice: line.unitPrice ?? 0,
});

const itemGrid = 'grid grid-cols-[1fr_90px_90px_130px_120px_40px] items-center gap-3';

function RequestForm({ request }: { request?: RequestDetail }) {
  const navigate = useNavigate();
  const { user, today, quarter } = useSession();
  const suppliers = useSuppliers();
  const usage = useLimits(quarter).data?.departments.find(
    (item) => item.department.id === user.department.id,
  );

  const [title, setTitle] = useState(request?.title ?? '');
  const [justification, setJustification] = useState(request?.justification ?? '');
  const [supplierId, setSupplierId] = useState(request?.supplier.id ?? '');
  const [neededBy, setNeededBy] = useState(request?.neededBy ?? '');
  const [lines, setLines] = useState<Line[]>(
    () =>
      request?.items.map(({ description, quantity, unit, unitPrice }) =>
        newLine({ description, quantity: String(quantity), unit, unitPrice }),
      ) ?? [newLine()],
  );
  const [problem, setProblem] = useState<string | null>(null);
  // Saving and submitting are two calls: a retry after a failed submit must reuse the draft.
  const [savedId, setSavedId] = useState(request?.id);

  const save = useWrite(
    async ({ input, submit }: { input: SaveRequestInput; submit: boolean }) => {
      const saved = savedId
        ? await api.updateRequest(savedId, input)
        : await api.createRequest(input);
      setSavedId(saved.id);
      return submit ? api.submitRequest(saved.id) : saved;
    },
    (saved) => navigate(`/requests/${saved.id}`),
  );

  const change = (key: number, patch: Partial<Line>) =>
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  const total = requestTotal(lines.map(priced));

  const send = (submit: boolean) => {
    const parsed = saveRequestSchema.safeParse({
      title,
      justification,
      supplierId,
      neededBy,
      items: lines.map((line) => ({
        description: line.description,
        unit: line.unit,
        ...priced(line),
      })),
    });
    if (!parsed.success) {
      const [field, index] = parsed.error.issues[0]?.path ?? [];
      const messages: Record<string, string> = {
        title: 'Give the request a title.',
        justification: 'Explain why the purchase is needed.',
        supplierId: 'Pick a supplier.',
        neededBy: 'Set the date you need the delivery by.',
      };
      setProblem(
        field === 'items'
          ? typeof index === 'number'
            ? `Item ${index + 1} needs a description, a unit, a whole quantity and a price.`
            : (parsed.error.issues[0]?.message ?? 'Check the items.')
          : (messages[String(field)] ?? 'Check the form.'),
      );
      return;
    }
    setProblem(null);
    save.mutate({ input: parsed.data, submit });
  };
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    send(true);
  };

  return (
    <form onSubmit={onSubmit}>
      <PageHeader
        eyebrow={request?.number}
        title={request ? 'Edit request' : 'New request'}
        description={`${user.name}, ${user.department.name}`}
      />
      <div className="grid grid-cols-[1fr_340px] items-start gap-6">
        <div className="space-y-6">
          <Panel>
            <div className="grid grid-cols-2 gap-4 px-5 py-5">
              <Field label="What do you need?" className="col-span-2">
                <Input
                  value={title}
                  maxLength={120}
                  onChange={(event) => setTitle(event.target.value)}
                />
              </Field>
              <Field label="Supplier">
                <Select value={supplierId} onChange={(event) => setSupplierId(event.target.value)}>
                  <option value="">Choose a supplier</option>
                  {suppliers.data
                    ?.filter((item) => item.active)
                    .map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} ({item.category})
                      </option>
                    ))}
                </Select>
              </Field>
              <Field label="Needed by">
                <Input
                  type="date"
                  min={today}
                  value={neededBy}
                  onChange={(event) => setNeededBy(event.target.value)}
                />
              </Field>
              <Field
                label="Why is it needed?"
                hint="Approvers read this first."
                className="col-span-2"
              >
                <Textarea
                  value={justification}
                  maxLength={2000}
                  onChange={(event) => setJustification(event.target.value)}
                />
              </Field>
            </div>
          </Panel>

          <Panel title="Items">
            <div className="space-y-2 px-5 py-4">
              <div className={`${itemGrid} text-xs font-semibold text-stone-500`}>
                <span>Description</span>
                <span>Quantity</span>
                <span>Unit</span>
                <span>Unit price, €</span>
                <span className="text-right">Total</span>
              </div>
              {lines.map((line, index) => (
                <div key={line.key} className={itemGrid}>
                  <Input
                    aria-label={`Item ${index + 1} description`}
                    value={line.description}
                    maxLength={160}
                    onChange={(event) => change(line.key, { description: event.target.value })}
                  />
                  <Input
                    aria-label={`Item ${index + 1} quantity`}
                    type="number"
                    min={1}
                    step={1}
                    value={line.quantity}
                    onChange={(event) => change(line.key, { quantity: event.target.value })}
                  />
                  <Input
                    aria-label={`Item ${index + 1} unit`}
                    value={line.unit}
                    maxLength={20}
                    onChange={(event) => change(line.key, { unit: event.target.value })}
                  />
                  <MoneyInput
                    aria-label={`Item ${index + 1} unit price`}
                    value={line.unitPrice}
                    onChange={(unitPrice) => change(line.key, { unitPrice })}
                  />
                  <span className="tabular text-right text-sm font-semibold">
                    {formatMoney(lineTotal(priced(line)))}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove item ${index + 1}`}
                    disabled={lines.length === 1}
                    onClick={() =>
                      setLines((current) => current.filter((item) => item.key !== line.key))
                    }
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              <Button
                variant="ghost"
                className="-ml-3"
                onClick={() => setLines((current) => [...current, newLine()])}
              >
                <Plus className="h-4 w-4" /> Add item
              </Button>
            </div>
            <div className="flex items-baseline justify-between border-t-2 border-stone-900 px-5 py-3">
              <span className="text-sm font-semibold">Total</span>
              <span className="tabular text-xl font-bold">{formatMoney(total)}</span>
            </div>
          </Panel>

          {problem && <ErrorState error={new Error(problem)} />}
          {save.error && <ErrorState error={save.error} />}
          <div className="flex gap-2">
            <Button type="submit" variant="primary" disabled={save.isPending}>
              Submit for approval
            </Button>
            <Button disabled={save.isPending} onClick={() => send(false)}>
              {request ? 'Save changes' : 'Save draft'}
            </Button>
            <Button variant="ghost" onClick={() => navigate(-1)}>
              Cancel
            </Button>
          </div>
        </div>
        {usage && (
          <Panel title="After you submit" className="sticky top-6">
            <RoutePreview total={total} usage={usage} />
          </Panel>
        )}
      </div>
    </form>
  );
}

export function RequestFormPage() {
  const { id } = useParams();
  const query = useQuery({
    queryKey: ['request', id],
    queryFn: () => api.request(id ?? ''),
    enabled: id !== undefined,
  });
  if (!id) return <RequestForm />;
  if (query.error) return <ErrorState error={query.error} />;
  if (!query.data) return <Loading />;
  if (!query.data.can.edit) {
    return <ErrorState error={new Error('This request cannot be edited right now.')} />;
  }
  return <RequestForm key={id} request={query.data} />;
}
