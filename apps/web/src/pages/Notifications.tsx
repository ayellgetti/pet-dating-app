import { api, apiPage } from '@pet/client';
import type { NotificationType } from '@pet/types';
import { Alert, Button, Page } from '@pet/ui';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { EditingNotice } from '../common';
import { Calendar, Chat, Heart } from '../icons';
import { type Me } from '../session';

type Notice = { id: string; type: NotificationType; matchId: string | null; petName: string | null; readAt: string | null; createdAt: string };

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

function text({ type, petName }: Notice) {
  const about = petName ? ` about ${petName}` : '';
  return {
    MATCH_CREATED: `You have a new match${petName ? ` with ${petName}` : ''}.`,
    MESSAGE_RECEIVED: `New message${about}.`,
    MEETUP_PROPOSED: `A meetup was proposed${about}.`,
    MEETUP_ACCEPTED: `A meetup${about} is confirmed.`,
    MEETUP_DECLINED: `A meetup${about} was declined.`,
    MEETUP_RESCHEDULED: `New terms were proposed for a meetup${about}.`,
    MEETUP_CANCELLED: `A meetup${about} was cancelled. Do not go.`,
  }[type];
}

const iconFor = (type: NotificationType) => (type === 'MATCH_CREATED' ? Heart : type === 'MESSAGE_RECEIVED' ? Chat : Calendar);

export function Notifications({ me }: { me: Me }) {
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
      <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-3xl bg-surface shadow-soft empty:hidden">
        {list.map((notice) => {
          const Icon = iconFor(notice.type);
          return (
            <li key={notice.id}>
              <Link
                // A meetup notice, and any whose match is gone, is answered on the meetups screen.
                to={notice.matchId && !notice.type.startsWith('MEETUP_') ? `/matches/${notice.matchId}` : '/meetups'}
                className="flex min-h-16 items-center gap-3 p-4 hover:bg-primary-soft"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className={notice.readAt ? '' : 'font-semibold'}>
                    {!notice.readAt && <span className="mr-2 text-primary-strong">New</span>}
                    {text(notice)}
                  </span>
                  <time dateTime={notice.createdAt} className="text-sm text-muted">
                    {new Date(notice.createdAt).toLocaleString()}
                  </time>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {notices.hasNextPage && (
        <Button variant="secondary" loading={notices.isFetchingNextPage} onClick={() => notices.fetchNextPage()}>
          Show more
        </Button>
      )}
    </Page>
  );
}
