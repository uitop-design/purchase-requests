import { type FormEvent, useState } from 'react';
import { Avatar, Button, ErrorState, Input, Panel } from '../components/ui';
import { api, type RequestDetail } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { useWrite } from '../lib/queries';
import { EVENT_TEXT } from './events';

export function History({ request }: { request: RequestDetail }) {
  const [text, setText] = useState('');
  const comment = useWrite(
    () => api.comment(request.id, text.trim()),
    () => setText(''),
  );
  const submit = (event: FormEvent) => {
    event.preventDefault();
    comment.mutate(undefined);
  };
  return (
    <Panel title="History">
      <ol className="space-y-4 px-5 py-4">
        {request.events.map((event) => (
          <li key={event.id} className="flex gap-3 text-sm">
            <Avatar name={event.actor.name} />
            <div className="min-w-0 flex-1">
              <div className="flex justify-between gap-4">
                <span>
                  <span className="font-semibold">{event.actor.name}</span> {EVENT_TEXT[event.type]}
                </span>
                <span className="shrink-0 text-xs text-stone-500">
                  {formatDateTime(event.createdAt)}
                </span>
              </div>
              {event.detail && <p className="mt-0.5 text-stone-600">{event.detail}</p>}
            </div>
          </li>
        ))}
      </ol>
      <form onSubmit={submit} className="border-t border-stone-200 px-5 py-4">
        <div className="flex gap-2">
          <Input
            aria-label="Comment"
            placeholder="Write a comment"
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <Button type="submit" disabled={!text.trim() || comment.isPending}>
            Send
          </Button>
        </div>
        {comment.error && <ErrorState error={comment.error} />}
      </form>
    </Panel>
  );
}
