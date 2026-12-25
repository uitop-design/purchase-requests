import { STAGE_LABELS } from '@purchase-requests/shared';
import { Check, Clock, CornerUpLeft, Minus, X } from 'lucide-react';
import type { ApprovalStep } from '../lib/api';
import { cn } from '../lib/cn';
import { formatDateTime } from '../lib/format';

const MARKS = {
  WAITING: { icon: Clock, className: 'border-stone-400 bg-white text-stone-500', text: 'Waiting' },
  APPROVED: {
    icon: Check,
    className: 'border-green-700 bg-green-700 text-white',
    text: 'Approved',
  },
  REJECTED: { icon: X, className: 'border-red-700 bg-red-700 text-white', text: 'Rejected' },
  RETURNED: {
    icon: CornerUpLeft,
    className: 'border-red-700 bg-white text-red-700',
    text: 'Returned',
  },
  SKIPPED: {
    icon: Minus,
    className: 'border-stone-300 bg-stone-100 text-stone-400',
    text: 'Not reached',
  },
};

export function ApprovalTrail({ steps }: { steps: ApprovalStep[] }) {
  const rounds = [...new Set(steps.map((step) => step.round))].sort((a, b) => b - a);
  const current = steps.find((step) => step.status === 'WAITING');
  return (
    <div className="divide-y divide-stone-200">
      {rounds.map((round) => (
        <div key={round} className="px-5 py-4">
          {rounds.length > 1 && (
            <h3 className="mb-3 text-xs font-semibold text-stone-500">Round {round}</h3>
          )}
          <ol className="space-y-4">
            {steps
              .filter((step) => step.round === round)
              .map((step) => {
                const { icon: Icon, className, text } = MARKS[step.status];
                return (
                  <li key={step.id} className="flex gap-3">
                    <span
                      className={cn(
                        'flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2',
                        step.id === current?.id
                          ? 'border-orange-600 bg-white text-orange-700'
                          : className,
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" strokeWidth={3} />
                    </span>
                    <div className="min-w-0 text-sm">
                      <div className="font-semibold">{STAGE_LABELS[step.stage]}</div>
                      <div className="text-stone-600">
                        {step.decidedBy && step.decidedAt
                          ? `${text} by ${step.decidedBy}, ${formatDateTime(step.decidedAt)}`
                          : step.status === 'WAITING'
                            ? step.candidates.join(' or ')
                            : text}
                      </div>
                      {step.comment && (
                        <p className="mt-1.5 border-l-2 border-stone-300 pl-3 text-stone-700">
                          {step.comment}
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
          </ol>
        </div>
      ))}
    </div>
  );
}
