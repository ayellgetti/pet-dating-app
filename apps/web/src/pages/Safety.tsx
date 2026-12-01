import { Loaded, api, apiPage, orNull, useForm, words } from '@pet/client';
import { createReportSchema, deletionRequestSchema, REPORT_CATEGORIES } from '@pet/types';
import { Alert, Button, Card, Page, SelectField, TextAreaField, TextField } from '@pet/ui';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import type { Me, PublicProfile } from '../session';
import { ProfileCard } from './ProfileCard';

type Blocked = { ownerId: string; displayName: string | null };

function BlockedList() {
  const client = useQueryClient();
  const blocks = useInfiniteQuery({
    queryKey: ['blocks'],
    queryFn: ({ pageParam }) => apiPage<Blocked>('/me/blocks', pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor,
  });
  const unblock = useMutation({
    mutationFn: (ownerId: string) => api(`/owners/${ownerId}/block`, undefined, 'DELETE'),
    onSuccess: () => client.invalidateQueries({ queryKey: ['blocks'] }),
  });
  const list = blocks.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <Card title="Blocked owners">
      {blocks.isPending && <p role="status">Loading…</p>}
      {blocks.data && !list.length && <p>You have not blocked anyone.</p>}
      <ul className="flex flex-col gap-2">
        {list.map(({ ownerId, displayName }) => (
          <li key={ownerId} className="flex items-center justify-between gap-3">
            {/* Names are withheld when that profile is not shown. */}
            <span>{displayName ?? `Hidden profile ${ownerId.slice(0, 8)}`}</span>
            <Button variant="secondary" loading={unblock.isPending && unblock.variables === ownerId} onClick={() => unblock.mutate(ownerId)}>
              Unblock
            </Button>
          </li>
        ))}
      </ul>
      {blocks.hasNextPage && (
        <Button variant="secondary" loading={blocks.isFetchingNextPage} onClick={() => blocks.fetchNextPage()}>
          Show more
        </Button>
      )}
      {(blocks.error ?? unblock.error) && <Alert tone="error">{(blocks.error ?? unblock.error)!.message}</Alert>}
    </Card>
  );
}

function DeletionCard({ me }: { me: Me }) {
  const client = useQueryClient();
  const form = useForm({
    schema: deletionRequestSchema,
    messages: { password: 'Enter your password.' },
    send: async (input) => {
      if (!window.confirm('Ask for your account to be deleted? You cannot cancel this yourself.')) return null;
      return api<Me>('/me/deletion-request', input);
    },
    onSuccess: (updated) => updated && client.setQueryData(['me'], updated),
  });
  if (me.status === 'DELETION_REQUESTED') {
    return (
      <Card title="Delete your account">
        <Alert tone="info">Requested on {new Date(me.deletionRequestedAt!).toLocaleDateString()}. Your profile is hidden.</Alert>
      </Card>
    );
  }
  return (
    <Card title="Delete your account">
      <p>Your profile is hidden at once and your account can no longer be changed. Data is not erased immediately.</p>
      <form className="flex flex-col gap-3" onSubmit={form.onSubmit} noValidate>
        <TextField label="Your password" name="password" type="password" autoComplete="current-password" error={form.errors.password} />
        {form.failure && <Alert tone="error">{form.failure.message}</Alert>}
        <Button type="submit" variant="destructive" loading={form.pending}>
          Request deletion
        </Button>
      </form>
    </Card>
  );
}

export function Safety({ me }: { me: Me }) {
  return (
    <Page title="Safety and account">
      <Card title="Report a problem">
        <p>Tell the moderators about a person, an animal welfare concern, or a problem with the app.</p>
        <p>
          <Link className="underline" to="/report">Make a report</Link>
        </p>
      </Card>
      <BlockedList />
      <DeletionCard me={me} />
    </Page>
  );
}

export function Report() {
  const params = useSearchParams()[0];
  const ownerId = params.get('owner');
  const petId = params.get('pet');
  const form = useForm({
    schema: createReportSchema,
    read: (data) => ({
      category: data.get('category'),
      details: orNull(data, 'details'),
      ...(ownerId ? { targetOwnerId: ownerId } : {}),
      ...(petId ? { targetPetId: petId } : {}),
    }),
    messages: { targetOwnerId: 'This link does not point to an owner.', targetPetId: 'This link does not point to a pet.' },
    send: (input) => api('/reports', input),
  });
  if (form.done) {
    return (
      <Page title="Report sent">
        <Alert tone="success">A moderator will review your report.</Alert>
        <p>If an animal or a person is in immediate danger, contact the local authorities.</p>
        <p>
          <Link className="underline" to="/safety">Back to safety</Link>
        </p>
      </Page>
    );
  }
  return (
    <Page title={ownerId ? 'Report this owner' : petId ? 'Report this pet' : 'Make a report'}>
      <form className="flex flex-col gap-4" onSubmit={form.onSubmit} noValidate>
        <SelectField label="What is this about?" name="category" empty="Choose one" defaultValue={params.get('category') ?? ''} error={form.errors.category} options={Object.fromEntries(REPORT_CATEGORIES.map((c) => [c, words(c)]))} />
        <TextAreaField label="What happened? (optional)" name="details" error={form.errors.details} />
        {(form.failure || form.errors.targetOwnerId || form.errors.targetPetId) && (
          <Alert tone="error">{form.failure?.message ?? form.errors.targetOwnerId ?? form.errors.targetPetId}</Alert>
        )}
        <Button type="submit" loading={form.pending}>
          Send report
        </Button>
      </form>
    </Page>
  );
}

export function OwnerProfilePage({ me }: { me: Me }) {
  const ownerId = useParams().ownerId!;
  const client = useQueryClient();
  const profile = useQuery({
    queryKey: ['owner', ownerId],
    queryFn: () => api<PublicProfile>(`/owners/${encodeURIComponent(ownerId)}/public`),
    // A cached copy must not stay on screen after the owner hides or blocks.
    gcTime: 0,
  });
  const block = useMutation({
    mutationFn: () => api(`/owners/${encodeURIComponent(ownerId)}/block`, {}),
    onSuccess: () => client.invalidateQueries({ queryKey: ['blocks'] }),
  });

  if (block.isSuccess) {
    return (
      <Page title="Owner blocked">
        <Alert tone="success">You will no longer see each other.</Alert>
        <p>
          <Link className="underline" to="/safety">Manage blocked owners</Link>
        </p>
      </Page>
    );
  }
  return (
    <Loaded query={profile} title="Owner profile">
      {(data) => (
        <Page title="Owner profile">
          <ProfileCard profile={data} />
          {data.id !== me.id && (
            <>
              <Link className="underline" to={`/report?owner=${data.id}`}>Report this owner</Link>
              <Button variant="destructive" loading={block.isPending} onClick={() => window.confirm(`Block ${data.displayName}?`) && block.mutate()}>
                Block this owner
              </Button>
            </>
          )}
          {block.error && <Alert tone="error">{block.error.message}</Alert>}
        </Page>
      )}
    </Loaded>
  );
}
