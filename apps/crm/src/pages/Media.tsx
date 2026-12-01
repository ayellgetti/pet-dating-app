import { api, useForm, words } from '@pet/client';
import { mediaDecisionSchema } from '@pet/types';
import { Alert, Button, TextAreaField } from '@pet/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { shortId, when } from '../session';
import { PagedList } from './Paged';

type Waiting = { id: string; ownerId: string; petId: string | null; kind: string; createdAt: string };

/** Mounted only when a moderator asks to see the file, because viewing it is written to the audit log. */
function Review({ item, onDecided }: { item: Waiting; onDecided: (message: string) => void }) {
  const client = useQueryClient();
  const refresh = () => {
    void client.invalidateQueries({ queryKey: ['notifications'] });
    return client.invalidateQueries({ queryKey: ['media'] });
  };
  const decide = (body: unknown) => api(`/admin/media/${item.id}/decision`, body);
  const approve = useMutation({
    mutationFn: () => decide({ decision: 'APPROVED' }),
    onSuccess: () => {
      onDecided('Photo approved.');
      void refresh();
    },
  });
  const reject = useForm({
    schema: mediaDecisionSchema,
    read: (data) => ({ decision: 'REJECTED', reason: data.get('reason') }),
    messages: { reason: 'Say why it is rejected.' },
    send: decide,
    onSuccess: () => {
      onDecided('Photo rejected.');
      void refresh();
    },
  });
  const failure = approve.error ?? reject.failure;
  return (
    <div className="flex flex-col gap-3">
      <img src={`/api/admin/media/${item.id}/file`} alt={`Waiting ${words(item.kind).toLowerCase()} from owner ${shortId(item.ownerId)}`} className="max-h-96 max-w-full self-start rounded-2xl" />
      <Button onClick={() => approve.mutate()} loading={approve.isPending} disabled={reject.pending}>
        Approve
      </Button>
      <form className="flex flex-col gap-2" onSubmit={reject.onSubmit} noValidate>
        <TextAreaField label="Reason for rejecting" name="reason" error={reject.errors.reason} hint="Rejection is final." />
        <Button type="submit" variant="destructive" loading={reject.pending} disabled={approve.isPending}>
          Reject
        </Button>
      </form>
      {failure && (
        <>
          {/* The owner may have replaced or removed the file while it waited. */}
          <Alert tone="error">{failure.message}</Alert>
          <Button variant="secondary" onClick={() => void refresh()}>
            Reload the queue
          </Button>
        </>
      )}
    </div>
  );
}

export function Media() {
  const [open, setOpen] = useState<string>();
  const [done, setDone] = useState<string>();
  return (
    <PagedList<Waiting>
      title="Photos to review"
      path="/admin/media"
      queryKey={['media']}
      empty="No photos are waiting."
      toolbar={
        <>
          <p>Oldest first. Your own uploads are left out. Opening a photo is recorded.</p>
          {done && <Alert tone="success">{done}</Alert>}
        </>
      }
    >
      {(items) => (
        <ul className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((item) => (
            <li key={item.id} className="flex flex-col gap-3 rounded-2xl bg-surface shadow-soft p-4">
              <p>
                <strong>{item.kind === 'AVATAR' ? 'Profile photo' : 'Pet photo'}</strong> from owner {shortId(item.ownerId)}, {when(item.createdAt)}
              </p>
              <Button
                variant="secondary"
                aria-expanded={open === item.id}
                onClick={() => {
                  setDone(undefined);
                  setOpen(open === item.id ? undefined : item.id);
                }}
              >
                {open === item.id ? 'Close' : 'Review'}
              </Button>
              {open === item.id && <Review item={item} onDecided={setDone} />}
            </li>
          ))}
        </ul>
      )}
    </PagedList>
  );
}
