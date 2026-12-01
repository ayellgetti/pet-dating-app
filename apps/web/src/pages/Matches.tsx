import { api, ApiError, apiPage, useForm } from '@pet/client';
import { sendMessageSchema } from '@pet/types';
import { Alert, Button, Page, TextAreaField } from '@pet/ui';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { EditingNotice } from '../common';
import { type Me } from '../session';
import { ChatMeetup } from './Meetups';
import { BlockButton, DISTANCE, type OtherPet } from './PetCard';

type Match = { matchId: string; createdAt: string; pet: OtherPet };
type Message = { id: string; body: string; createdAt: string; mine: boolean };
type Notification = { id: string; matchId: string; readAt: string | null };

/** shortcut: new messages arrive by asking again every few seconds; switch when a realtime transport is chosen. */
export const CHAT_REFRESH_MS = 5000;

/** The newest notifications. Older unread ones do not matter for the "new" mark. */
const useUnread = (enabled: boolean) =>
  useQuery({
    queryKey: ['notifications'],
    queryFn: async () => (await apiPage<Notification>('/notifications')).items.filter((n) => !n.readAt),
    enabled,
  });

function NeedsVerification({ me, title }: { me: Me; title: string }) {
  return (
    <Page title={title}>
      <EditingNotice me={me} />
      <p>Matches and messages need a verified, active account.</p>
    </Page>
  );
}

export function Matches({ me }: { me: Me }) {
  const active = me.status === 'ACTIVE';
  const matches = useInfiniteQuery({
    queryKey: ['matches'],
    queryFn: ({ pageParam }) => apiPage<Match>('/matches', pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor,
    gcTime: 0,
    enabled: active,
  });
  const unread = useUnread(active);
  if (!active) return <NeedsVerification me={me} title="Matches" />;
  const list = matches.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <Page title="Matches">
      <p>
        <Link className="underline" to="/meetups">Your meetups</Link>
      </p>
      {matches.isPending && <p role="status">Loading…</p>}
      {matches.isError && (
        <>
          <Alert tone="error">{matches.error.message}</Alert>
          <Button onClick={() => matches.refetch()} loading={matches.isFetching}>
            Try again
          </Button>
        </>
      )}
      {matches.data && !list.length && (
        <p>
          No matches yet. A match appears when you and another owner like each other's pets.{' '}
          <Link className="underline" to="/discover">Discover pets</Link>
        </p>
      )}
      <ul className="flex flex-col gap-3">
        {list.map(({ matchId, pet }) => (
          <li key={matchId}>
            <Link to={`/matches/${matchId}`} className="flex min-h-11 items-center gap-3 rounded-lg bg-surface p-3 hover:underline">
              {pet.photoIds[0] && <img src={`/api/media/${pet.photoIds[0]}`} alt="" className="h-14 w-14 rounded-full object-cover" />}
              <span className="flex flex-col">
                <span className="font-semibold">
                  {pet.name}
                  {unread.data?.some((n) => n.matchId === matchId) && <span className="ml-2 text-primary">New match</span>}
                </span>
                <span className="text-muted">{['Social', pet.owner.displayName, pet.distanceBand && DISTANCE[pet.distanceBand]].filter(Boolean).join(' · ')}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {matches.hasNextPage && (
        <Button variant="secondary" loading={matches.isFetchingNextPage} onClick={() => matches.fetchNextPage()}>
          Show more
        </Button>
      )}
    </Page>
  );
}

function MessageForm({ matchId, onSent }: { matchId: string; onSent: () => unknown }) {
  const element = useRef<HTMLFormElement>(null);
  const form = useForm({
    schema: sendMessageSchema,
    messages: { body: 'Write a message of up to 2000 characters.' },
    send: (input) => api(`/matches/${matchId}/messages`, input),
    // Cleared only once sent, so a failure keeps what was typed.
    onSuccess: () => {
      element.current?.reset();
      void onSent();
    },
  });
  return (
    <form ref={element} className="flex flex-col gap-3" onSubmit={form.onSubmit} noValidate>
      <TextAreaField label="Your message" name="body" rows={2} error={form.errors.body} />
      {form.failure && <Alert tone="error">{form.failure.message}</Alert>}
      <Button type="submit" loading={form.pending}>
        Send
      </Button>
    </form>
  );
}

export function Chat({ me }: { me: Me }) {
  const matchId = useParams().matchId!;
  const path = `/matches/${encodeURIComponent(matchId)}`;
  const client = useQueryClient();
  const navigate = useNavigate();
  const active = me.status === 'ACTIVE';
  const match = useQuery({ queryKey: ['match', matchId], queryFn: () => api<Match>(path), gcTime: 0, enabled: active });
  const messages = useInfiniteQuery({
    queryKey: ['messages', matchId],
    queryFn: ({ pageParam }) => apiPage<Message>(`${path}/messages`, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor,
    refetchInterval: CHAT_REFRESH_MS,
    // Private messages are not kept after leaving the chat.
    gcTime: 0,
    enabled: active,
  });

  // Opening the chat is what reads its "new match" notification.
  const unread = useUnread(active);
  const toRead = unread.data?.filter((n) => n.matchId === matchId).map((n) => n.id).join(',') ?? '';
  useEffect(() => {
    if (!toRead) return;
    void Promise.all(toRead.split(',').map((id) => api(`/notifications/${id}/read`, {})))
      .then(() => client.invalidateQueries({ queryKey: ['notifications'] }))
      // Not worth interrupting the chat: it will be tried again next time.
      .catch(() => {});
  }, [toRead, client]);

  const leave = () => {
    client.removeQueries({ queryKey: ['messages', matchId] });
    navigate('/matches');
  };
  const unmatch = useMutation({ mutationFn: () => api(`${path}/unmatch`, {}), onSuccess: leave });

  if (!active) return <NeedsVerification me={me} title="Chat" />;
  // Either request can discover that the match has gone (unmatched, blocked, reported).
  const gone = [match.error, messages.error].some((e) => e instanceof ApiError && e.status === 404);
  if (gone) {
    return (
      <Page title="Chat closed">
        <Alert tone="info">This match is no longer available.</Alert>
        <p>
          <Link className="underline" to="/matches">Back to matches</Link>
        </p>
      </Page>
    );
  }
  const pet = match.data?.pet;
  // The API sends newest first; a conversation reads oldest first.
  const thread = messages.data?.pages.flatMap((p) => p.items).reverse() ?? [];
  const failure = match.error ?? messages.error;

  return (
    <Page title={pet ? `Chat about ${pet.name}` : 'Chat'}>
      <p>
        <Link className="underline" to="/matches">Back to matches</Link>
      </p>
      <p className="text-sm text-muted">Social match. Meet in a public place, and never share your home address early on.</p>
      <ChatMeetup matchId={matchId} />
      {failure && <Alert tone="error">{failure.message}</Alert>}
      {messages.isPending && <p role="status">Loading messages…</p>}
      {messages.hasNextPage && (
        <Button variant="secondary" loading={messages.isFetchingNextPage} onClick={() => messages.fetchNextPage()}>
          Show earlier messages
        </Button>
      )}
      {messages.data && !thread.length && <p>No messages yet. Say hello.</p>}
      <ol role="log" aria-label="Messages" className="flex flex-col gap-2">
        {thread.map((m) => (
          <li key={m.id} className={`max-w-[85%] rounded-lg p-3 ${m.mine ? 'self-end bg-primary text-surface' : 'self-start bg-surface'}`}>
            <span className="sr-only">{m.mine ? 'You: ' : 'Them: '}</span>
            <span className="whitespace-pre-line break-words">{m.body}</span>
            <time dateTime={m.createdAt} className="mt-1 block text-xs opacity-80">
              {new Date(m.createdAt).toLocaleString()}
            </time>
          </li>
        ))}
      </ol>
      <MessageForm matchId={matchId} onSent={() => client.invalidateQueries({ queryKey: ['messages', matchId] })} />
      {pet && (
        <div className="flex flex-col gap-2 border-t border-border pt-4">
          <Link className="py-2 underline" to={`/report?owner=${pet.owner.id}`}>
            Report this owner
          </Link>
          <Button
            variant="secondary"
            loading={unmatch.isPending}
            onClick={() => window.confirm(`Unmatch from ${pet.name}? The chat closes for both of you and cannot be reopened.`) && unmatch.mutate()}
          >
            Unmatch
          </Button>
          {unmatch.error && <Alert tone="error">{unmatch.error.message}</Alert>}
          <BlockButton ownerId={pet.owner.id} about={pet.name} onBlocked={leave} />
        </div>
      )}
    </Page>
  );
}
