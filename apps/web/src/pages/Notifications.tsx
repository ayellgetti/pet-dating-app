import { api, apiPage } from '@pet/client';
import type { NotificationType } from '@pet/types';
import { Alert, Button, Page } from '@pet/ui';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { EditingNotice } from '../common';
import { Calendar, Chat, Heart } from '../icons';
import { type Me } from '../session';
import { ago, useClock } from '../time';

type Notice = {
  id: string;
  type: NotificationType;
  matchId: string | null;
  petName: string | null;
  petPhotoId: string | null;
  readAt: string | null;
  createdAt: string;
};

/** shortcut: asked again every 30 seconds, and nothing arrives while the app is closed; add push with a delivery provider. */
export const NOTICE_REFRESH_MS = 30_000;

/** The newest unread notices. Older ones do not matter for the marks and the count. */
export const useUnread = (enabled: boolean) =>
  useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: async () => (await apiPage<Notice>('/notifications')).items.filter((n) => !n.readAt),
    enabled,
    refetchInterval: NOTICE_REFRESH_MS,
  });

/** Opening the place a notice points at is what reads it. */
export function useMarkRead(enabled: boolean, about: (notice: Notice) => boolean) {
  const client = useQueryClient();
  const ids = useUnread(enabled).data?.filter(about).map((n) => n.id).join(',') ?? '';
  useEffect(() => {
    if (!ids) return;
    // A newer message may have replaced a notice meanwhile, so one refusal must not stop the rest.
    // Failures are not worth interrupting the screen: it is tried again next time.
    void Promise.allSettled(ids.split(',').map((id) => api(`/notifications/${id}/read`, {}))).then(() => {
      void client.invalidateQueries({ queryKey: ['notifications'] });
      // A notice may report a change to a plan that the screen does not show yet.
      void client.invalidateQueries({ queryKey: ['meetups'] });
    });
  }, [ids, client]);
}

/** What happened, in a few words that follow the pet's name. */
const WHAT: Record<NotificationType, string> = {
  MATCH_CREATED: 'New match',
  MESSAGE_RECEIVED: 'New message',
  MEETUP_PROPOSED: 'Meetup proposed',
  MEETUP_ACCEPTED: 'Meetup confirmed',
  MEETUP_DECLINED: 'Meetup declined',
  MEETUP_RESCHEDULED: 'New meetup time proposed',
  MEETUP_CANCELLED: 'Meetup cancelled. Do not go.',
};

const iconFor = (type: NotificationType) => (type === 'MATCH_CREATED' ? Heart : type === 'MESSAGE_RECEIVED' ? Chat : Calendar);

function Row({ notice }: { notice: Notice }) {
  const { type, matchId, petName, petPhotoId, readAt, createdAt } = notice;
  const Icon = iconFor(type);
  return (
    <Link
      // A meetup notice, and any whose match is gone, is answered on the meetups screen.
      to={matchId && !type.startsWith('MEETUP_') ? `/matches/${matchId}` : '/meetups'}
      className="flex min-h-16 items-center gap-3 rounded-2xl px-1 py-3 hover:bg-primary-soft"
    >
      {petPhotoId ? (
        <img src={`/api/media/${petPhotoId}`} alt="" className="h-12 w-12 shrink-0 rounded-full object-cover" />
      ) : (
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
          <Icon className="h-5 w-5" />
        </span>
      )}
      <span className="min-w-0 flex-1">
        {!readAt && <span className="sr-only">Unread. </span>}
        {petName && <span className="font-bold">{petName}</span>}{' '}
        <span className={readAt ? 'text-muted' : 'font-semibold'}>{WHAT[type]}</span>
      </span>
      <span className="flex shrink-0 items-center gap-2">
        <time dateTime={createdAt} title={new Date(createdAt).toLocaleString()} className="text-xs text-muted">
          {ago(createdAt)}
        </time>
        {/* Unread shows as weight and a dot, never by colour alone. */}
        <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${readAt ? '' : 'bg-primary'}`} />
      </span>
    </Link>
  );
}

export function Notifications({ me }: { me: Me }) {
  useClock();
  const active = me.status === 'ACTIVE';
  const notices = useInfiniteQuery({
    queryKey: ['notifications', 'all'],
    queryFn: ({ pageParam }) => apiPage<Notice>('/notifications', pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor,
    gcTime: 0,
    enabled: active,
    refetchInterval: NOTICE_REFRESH_MS,
  });
  if (!active) {
    return (
      <Page title="Notifications">
        <EditingNotice me={me} />
        <p>Notifications need a verified, active account.</p>
      </Page>
    );
  }
  const list = notices.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <Page title="Notifications">
      {notices.isPending && <p role="status">Loading…</p>}
      {notices.isError && (
        <>
          <Alert tone="error">{notices.error.message}</Alert>
          <Button onClick={() => notices.refetch()} loading={notices.isFetching}>
            Try again
          </Button>
        </>
      )}
      {notices.data && !list.length && <p>Nothing yet.</p>}
      <ul className="flex flex-col empty:hidden">
        {list.map((notice) => (
          <li key={notice.id}>
            <Row notice={notice} />
          </li>
        ))}
      </ul>
      {notices.hasNextPage && (
        <Button variant="secondary" loading={notices.isFetchingNextPage} onClick={() => notices.fetchNextPage()}>
          Show more
        </Button>
      )}
    </Page>
  );
}
