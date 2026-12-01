import { api, ApiError, apiPage, useForm } from '@pet/client';
import { sendMessageSchema } from '@pet/types';
import { Alert, Button, Page } from '@pet/ui';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { EditingNotice } from '../common';
import { Back, Dots, Paw, Search, Send } from '../icons';
import { type Me } from '../session';
import { ago, agoSentence, useClock } from '../time';
import { ChatMeetup } from './Meetups';
import { useMarkRead, useUnread } from './Notifications';
import { BlockButton, type OtherPet } from './PetCard';

export type Match = {
  matchId: string;
  createdAt: string;
  myPetId: string;
  pet: OtherPet;
  lastMessage: { body: string; createdAt: string; mine: boolean } | null;
};
type Message = { id: string; body: string; createdAt: string; mine: boolean };

/** shortcut: new messages arrive by asking again every few seconds; switch when a realtime transport is chosen. */
export const CHAT_REFRESH_MS = 5000;

export function NeedsVerification({ me, title }: { me: Me; title: string }) {
  return (
    <Page title={title}>
      <EditingNotice me={me} />
      <p>Matches and messages need a verified, active account.</p>
    </Page>
  );
}

/** A pet's picture beside its name, which is why it needs no description of its own. */
function Avatar({ photoId, className }: { photoId: string | undefined; className: string }) {
  return photoId ? (
    <img src={`/api/media/${photoId}`} alt="" className={`${className} shrink-0 rounded-full object-cover`} />
  ) : (
    <span className={`${className} flex shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary`}>
      <Paw />
    </span>
  );
}

/** One conversation in the list: the pet, the latest message, and when. */
function Row({ match, unread }: { match: Match; unread: 'New match' | 'New message' | null }) {
  const { matchId, pet, lastMessage, createdAt } = match;
  const when = lastMessage?.createdAt ?? createdAt;
  return (
    <Link to={`/matches/${matchId}`} className="flex min-h-20 items-center gap-3 rounded-2xl px-1 py-3 hover:bg-primary-soft">
      <Avatar photoId={pet.photoIds[0]} className="h-16 w-16" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-2">
          <span className="truncate text-lg font-bold">{pet.name}</span>
          {/* The intent stays in sight wherever a conversation is shown. */}
          <span className="rounded-full border border-secondary px-2 text-xs font-semibold text-secondary">Social</span>
        </span>
        <span className={`line-clamp-2 break-words text-sm ${unread ? 'font-semibold text-text' : 'text-muted'}`}>
          {lastMessage ? `${lastMessage.mine ? 'You: ' : ''}${lastMessage.body}` : 'New social match. Say hello.'}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-2 self-start pt-1">
        <time dateTime={when} className="text-xs text-muted">
          {ago(when)}
        </time>
        {unread && (
          <span className="h-3 w-3 rounded-full bg-primary">
            <span className="sr-only">{unread}</span>
          </span>
        )}
      </span>
    </Link>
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
  const [search, setSearch] = useState<string | null>(null);
  useClock();
  if (!active) return <NeedsVerification me={me} title="Matches" />;
  const list = matches.data?.pages.flatMap((p) => p.items) ?? [];
  const wanted = search?.trim().toLowerCase() ?? '';
  // shortcut: looks only through the matches already loaded; search on the server once lists run to pages.
  const found = list.filter(({ pet }) => `${pet.name} ${pet.owner.displayName ?? ''}`.toLowerCase().includes(wanted));
  const mark = (matchId: string) => {
    const types = unread.data?.filter((n) => n.matchId === matchId).map((n) => n.type) ?? [];
    return types.includes('MATCH_CREATED') ? 'New match' : types.includes('MESSAGE_RECEIVED') ? 'New message' : null;
  };

  return (
    <Page
      title="Matches"
      action={
        <div className="flex">
          <button
            type="button"
            aria-label="Search matches"
            aria-pressed={search !== null}
            onClick={() => setSearch(search === null ? '' : null)}
            className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-primary-soft"
          >
            <Search />
          </button>
          <details className="relative">
            <summary aria-label="More options" className="flex h-11 w-11 cursor-pointer list-none items-center justify-center rounded-full hover:bg-primary-soft [&::-webkit-details-marker]:hidden">
              <Dots />
            </summary>
            <div className="absolute right-0 top-12 z-20 flex w-52 flex-col rounded-3xl border border-line bg-surface p-3 shadow-soft">
              <Link className="flex min-h-11 items-center justify-center underline" to="/meetups">
                Your meetups
              </Link>
            </div>
          </details>
        </div>
      }
    >
      {search !== null && (
        <input
          type="search"
          aria-label="Search by pet or owner name"
          placeholder="Search by name"
          autoFocus
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="min-h-12 rounded-full border border-border bg-surface px-5"
        />
      )}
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
      {list.length > 0 && !found.length && <p>No match has that name.</p>}
      {wanted && matches.hasNextPage && <p className="text-sm text-muted">Searching the matches shown. Show more to include older ones.</p>}
      <ul className="flex flex-col empty:hidden">
        {found.map((match) => (
          <li key={match.matchId}>
            <Row match={match} unread={mark(match.matchId)} />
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

/** The writing bar, fixed to the bottom of a phone screen. */
function MessageForm({ matchId, onSent }: { matchId: string; onSent: () => unknown }) {
  const element = useRef<HTMLFormElement>(null);
  const id = useId();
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
    <form
      ref={element}
      className="fixed inset-x-0 bottom-0 z-10 flex flex-col gap-2 bg-surface px-4 py-3 shadow-[0_-6px_24px_rgb(30_30_42/0.1)] sm:static sm:rounded-3xl sm:shadow-soft"
      onSubmit={form.onSubmit}
      noValidate
    >
      {form.failure && <Alert tone="error">{form.failure.message}</Alert>}
      {form.errors.body && (
        <p id={`${id}-error`} className="text-sm font-medium text-danger">
          {form.errors.body}
        </p>
      )}
      {/* One rounded bar, with the send button inside its end. */}
      <div className={`flex items-end gap-2 rounded-[1.75rem] border bg-line p-1 ${form.errors.body ? 'border-danger' : 'border-line'}`}>
        <label htmlFor={id} className="sr-only">
          Your message
        </label>
        <textarea
          id={id}
          name="body"
          rows={1}
          placeholder="Type a message"
          aria-invalid={!!form.errors.body}
          aria-describedby={form.errors.body ? `${id}-error` : undefined}
          className="max-h-32 min-h-11 flex-1 resize-none rounded-3xl bg-transparent px-4 py-2.5 placeholder:text-muted [field-sizing:content]"
        />
        <Button type="submit" aria-label="Send" aria-busy={form.pending} disabled={form.pending} className="h-11 min-h-11 w-11 shrink-0 !px-0">
          <Send className="h-5 w-5" />
        </Button>
      </div>
    </form>
  );
}

export function Chat({ me }: { me: Me }) {
  const matchId = useParams().matchId!;
  const path = `/matches/${encodeURIComponent(matchId)}`;
  useClock();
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

  // Meetup notices are left for the meetups screen, where they can be answered.
  useMarkRead(active, (n) => n.matchId === matchId && !n.type.startsWith('MEETUP_'));

  const leave = () => {
    client.removeQueries({ queryKey: ['messages', matchId] });
    navigate('/matches');
  };
  const unmatch = useMutation({ mutationFn: () => api(`${path}/unmatch`, {}), onSuccess: leave });

  const end = useRef<HTMLDivElement>(null);
  const opened = useRef(false);
  const newest = messages.data?.pages[0]?.items[0]?.id;
  // Follows the conversation, unless the reader has scrolled up to look at earlier messages.
  useEffect(() => {
    if (!newest) return;
    const nearEnd = window.innerHeight + window.scrollY >= document.body.scrollHeight - 300;
    if (!opened.current || nearEnd) end.current?.scrollIntoView?.({ block: 'end' });
    opened.current = true;
  }, [newest]);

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

  const title = pet ? `Chat about ${pet.name}` : 'Chat';

  return (
    <Page
      title={title}
      heading={
        <div className="flex items-center gap-3">
          <Link to="/matches" aria-label="Back to matches" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-primary-soft">
            <Back />
          </Link>
          <Avatar photoId={pet?.photoIds[0]} className="h-12 w-12" />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg font-bold">{title}</h1>
            {pet && <p className="truncate text-sm text-muted">{[pet.owner.displayName, 'Social match'].filter(Boolean).join(' · ')}</p>}
          </div>
          {pet && (
            <details className="relative">
              <summary aria-label="More options" className="flex h-11 w-11 cursor-pointer list-none items-center justify-center rounded-full hover:bg-primary-soft [&::-webkit-details-marker]:hidden">
                <Dots />
              </summary>
              <div className="absolute right-0 top-12 z-20 flex w-60 flex-col gap-2 rounded-3xl border border-line bg-surface p-3 shadow-soft">
                <Link className="flex min-h-11 items-center justify-center underline" to={`/report?owner=${pet.owner.id}`}>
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
            </details>
          )}
        </div>
      }
    >
      <p className="text-center text-xs text-muted">Meet in a public place, and never share your home address early on.</p>
      <ChatMeetup matchId={matchId} />
      {failure && <Alert tone="error">{failure.message}</Alert>}
      {messages.isPending && <p role="status">Loading messages…</p>}
      {messages.hasNextPage && (
        <Button variant="secondary" loading={messages.isFetchingNextPage} onClick={() => messages.fetchNextPage()}>
          Show earlier messages
        </Button>
      )}
      {messages.data && !thread.length && <p className="text-center text-muted">No messages yet. Say hello.</p>}
      <ol role="log" aria-label="Messages" className="flex min-h-[35dvh] flex-col justify-end gap-3">
        {thread.map((m) => (
          <li key={m.id} className={`flex max-w-[80%] flex-col gap-1 ${m.mine ? 'items-end self-end' : 'items-start self-start'}`}>
            <span className={`rounded-2xl px-4 py-3 ${m.mine ? 'rounded-br-none bg-primary text-surface' : 'rounded-bl-none bg-line'}`}>
              <span className="sr-only">{m.mine ? 'You: ' : 'Them: '}</span>
              <span className="whitespace-pre-line break-words">{m.body}</span>
            </span>
            <time dateTime={m.createdAt} title={new Date(m.createdAt).toLocaleString()} className="px-1 text-xs text-muted">
              {agoSentence(m.createdAt)}
            </time>
          </li>
        ))}
      </ol>
      <MessageForm matchId={matchId} onSent={() => client.invalidateQueries({ queryKey: ['messages', matchId] })} />
      {/* Room for the fixed writing bar, and the place to scroll to. */}
      <div ref={end} className="h-20 sm:h-0" />
    </Page>
  );
}
