import { useSessionUser } from '@pet/client';

export type Staff = { id: string; email: string; displayName: string; status: string; roles: string[] };

export const useMe = () => useSessionUser<Staff>();

/** What to show. The API checks the role in its database on every request, whatever this says. */
export const isModerator = (me: Staff) => me.status === 'ACTIVE' && me.roles.some((r) => r === 'MODERATOR' || r === 'ADMIN');
export const isAdmin = (me: Staff) => me.status === 'ACTIVE' && me.roles.includes('ADMIN');

export const when = (iso: string) => new Date(iso).toLocaleString();
export const shortId = (id: string) => id.slice(0, 8);

/** How long ago, in words: "less than an hour", "5 hours", "2 days". */
export function waited(iso: string, now = Date.now()) {
  const hours = Math.floor((now - new Date(iso).getTime()) / 3_600_000);
  if (hours < 1) return 'less than an hour';
  const [count, unit] = hours < 24 ? [hours, 'hour'] : [Math.floor(hours / 24), 'day'];
  return `${count} ${unit}${count === 1 ? '' : 's'}`;
}
