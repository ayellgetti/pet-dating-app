import { api, words } from '@pet/client';
import type { StaffNotice, StaffNotifications } from '@pet/types';
import { Alert, Button } from '@pet/ui';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Dropdown } from './Dropdown';
import { when } from './session';

const REFRESH_MS = 60_000;

const describe = ({ kind, id, detail }: StaffNotice): [to: string, text: string] =>
  kind === 'REPORT'
    ? [`/reports/${id}`, `New report: ${words(detail ?? '')}`]
    : kind === 'PHOTO'
      ? ['/media', `${detail === 'AVATAR' ? 'Profile' : 'Pet'} photo to review`]
      : ['/deletion-requests', 'Account asked to be deleted'];

const row = 'flex min-h-11 items-center justify-between gap-3 rounded-xl px-3 py-2 hover:bg-primary-soft';

/** The bell: how much waits for this member of staff, and the newest of it. */
export function Notifications() {
  const query = useQuery({ queryKey: ['notifications'], queryFn: () => api<StaffNotifications>('/admin/notifications'), refetchInterval: REFRESH_MS });
  const waiting = query.data?.waiting;
  const total = waiting ? waiting.reports + waiting.photos + (waiting.deletionRequests ?? 0) : null;

  return (
    <Dropdown
      label={total === null ? 'Notifications' : total ? `Notifications, ${total} waiting` : 'Notifications, nothing waiting'}
      panel="Notifications"
      trigger={
        <span className="relative flex h-11 w-11 items-center justify-center">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6" aria-hidden="true">
            <path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4" />
          </svg>
          {!!total && (
            <span aria-hidden="true" className="absolute right-0 top-0 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-xs font-bold text-surface">
              {total > 99 ? '99+' : total}
            </span>
          )}
        </span>
      }
    >
      <h2 className="px-3 py-2 font-semibold">Notifications</h2>
      {query.isPending && <p className="px-3 py-2 text-muted">Loading…</p>}
      {query.error && (
        <div className="flex flex-col gap-2 p-1">
          <Alert tone="error">{query.error.message}</Alert>
          <Button variant="secondary" onClick={() => void query.refetch()}>
            Try again
          </Button>
        </div>
      )}
      {query.data && (
        <>
          {!query.data.items.length && <p className="px-3 py-2 text-muted">Nothing is waiting.</p>}
          <ul className="max-h-[50vh] overflow-y-auto">
            {query.data.items.map((item) => {
              const [to, text] = describe(item);
              return (
                <li key={`${item.kind}-${item.id}`}>
                  <Link to={to} className={`${row} flex-col !items-start !gap-0`}>
                    <span className="font-medium">{text}</span>
                    <span className="text-sm text-muted">{when(item.createdAt)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <div className="mt-1 border-t border-line pt-1 text-sm">
            {(
              [
                ['/reports', 'All reports', waiting!.reports, 'new'],
                ['/media', 'All photos', waiting!.photos, 'waiting'],
                ['/deletion-requests', 'Deletion requests', waiting!.deletionRequests, 'waiting'],
              ] as const
            ).map(([to, text, count, state]) =>
              count === null ? null : (
                <Link key={to} to={to} aria-label={text} className={row}>
                  <span className="font-semibold text-primary-strong">{text}</span>
                  <span aria-hidden="true" className="text-muted">
                    {count} {state}
                  </span>
                </Link>
              ),
            )}
          </div>
        </>
      )}
    </Dropdown>
  );
}
