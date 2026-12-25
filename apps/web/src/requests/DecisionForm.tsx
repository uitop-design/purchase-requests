import type { DecisionInput } from '@purchase-requests/shared';
import { Check, CornerUpLeft, X } from 'lucide-react';
import { useId, useState } from 'react';
import { Button, ErrorState, Textarea } from '../components/ui';
import { api } from '../lib/api';
import { useWrite } from '../lib/queries';

/** Approve with an optional comment; rejecting and returning need an explanation. */
export function DecisionForm({ requestId }: { requestId: string }) {
  const fieldId = useId();
  const [comment, setComment] = useState('');
  const decide = useWrite((decision: DecisionInput['decision']) =>
    api.decide(requestId, { decision, comment }),
  );
  const missingComment = comment.trim() === '';
  return (
    <div className="space-y-3">
      <label htmlFor={fieldId} className="block text-sm font-semibold">
        Comment
        <span className="font-normal text-stone-500"> (required to return or reject)</span>
      </label>
      <Textarea
        id={fieldId}
        rows={2}
        value={comment}
        onChange={(event) => setComment(event.target.value)}
      />
      {decide.error && <ErrorState error={decide.error} />}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="primary"
          disabled={decide.isPending}
          onClick={() => decide.mutate('APPROVE')}
        >
          <Check className="h-4 w-4" /> Approve
        </Button>
        <Button
          disabled={missingComment || decide.isPending}
          onClick={() => decide.mutate('RETURN')}
        >
          <CornerUpLeft className="h-4 w-4" /> Return
        </Button>
        <Button
          variant="danger"
          disabled={missingComment || decide.isPending}
          onClick={() => decide.mutate('REJECT')}
        >
          <X className="h-4 w-4" /> Reject
        </Button>
      </div>
    </div>
  );
}
