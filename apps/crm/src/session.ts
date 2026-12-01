import { useSessionUser } from '@pet/client';

export type Staff = { id: string; email: string; displayName: string; status: string; roles: string[] };

export const useMe = () => useSessionUser<Staff>();

/** What to show. The API checks the role in its database on every request, whatever this says. */
export const isModerator = (me: Staff) => me.status === 'ACTIVE' && me.roles.some((r) => r === 'MODERATOR' || r === 'ADMIN');
export const isAdmin = (me: Staff) => me.status === 'ACTIVE' && me.roles.includes('ADMIN');

export const when = (iso: string) => new Date(iso).toLocaleString();
export const shortId = (id: string) => id.slice(0, 8);
