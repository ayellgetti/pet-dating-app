import { api, setSession } from '@pet/client';
import { Alert, Button } from '@pet/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { isAdmin, isModerator, type Staff } from './session';

export function SignOut() {
  const client = useQueryClient();
  const signOut = useMutation({ mutationFn: () => api('/auth/logout', {}), onSuccess: () => setSession(client, null) });
  return (
    <>
      <Button variant="secondary" onClick={() => signOut.mutate()} loading={signOut.isPending}>
        Sign out
      </Button>
      {signOut.error && <Alert tone="error">{signOut.error.message}</Alert>}
    </>
  );
}

type Group = [name: string, links: [to: string, label: string][]];

/** What to show. The API checks the role again on every request. */
const menuFor = (me: Staff): Group[] => [
  ['Moderation', [['/reports', 'Reports'], ['/media', 'Photos']]],
  ...(isAdmin(me) ? ([['Administration', [['/deletion-requests', 'Deletion requests'], ['/audit', 'Audit log']]]] satisfies Group[]) : []),
];

const brand = (
  <Link to="/" className="flex min-h-11 items-center text-lg font-bold text-primary">
    PET Moderation
  </Link>
);

function Sidebar({ me }: { me: Staff }) {
  const { key } = useLocation();
  // Remembers which page the phone menu was opened on, so any navigation closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === key;
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpenOn(null);
      button.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <header className="border-b border-line bg-surface md:sticky md:top-0 md:flex md:h-screen md:w-64 md:shrink-0 md:flex-col md:border-b-0 md:border-r">
      <div className="flex items-center justify-between px-4 py-3">
        {brand}
        <button
          ref={button}
          type="button"
          aria-expanded={open}
          aria-controls="admin-menu"
          onClick={() => setOpenOn(open ? null : key)}
          className="flex min-h-11 items-center rounded-full border border-border px-5 font-semibold aria-expanded:bg-primary-soft md:hidden"
        >
          Menu
        </button>
      </div>
      <div id="admin-menu" className={`${open ? 'flex' : 'hidden'} flex-col gap-4 px-3 pb-4 md:flex md:min-h-0 md:flex-1 md:overflow-y-auto`}>
        <nav aria-label="Main" className="flex flex-col gap-4">
          {menuFor(me).map(([name, links]) => (
            <div key={name}>
              <p id={`menu-${name}`} className="px-3 pb-1 text-sm font-semibold text-muted">
                {name}
              </p>
              <ul aria-labelledby={`menu-${name}`} className="flex flex-col gap-1">
                {links.map(([to, label]) => (
                  <li key={to}>
                    <NavLink
                      to={to}
                      className={({ isActive }) =>
                        `flex min-h-11 items-center rounded-full px-3 hover:bg-primary-soft ${isActive ? 'bg-primary-soft font-semibold text-primary-strong' : ''}`
                      }
                    >
                      {label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div role="group" aria-label="Signed in" className="flex flex-col gap-2 border-t border-line px-1 pt-4 md:mt-auto">
          <p className="break-all text-sm">
            {me.email}
            <span className="block text-muted">{isAdmin(me) ? 'Administrator' : 'Moderator'}</span>
          </p>
          <SignOut />
        </div>
      </div>
    </header>
  );
}

/** Staff get the admin layout: the menu down the side, or behind a button on a phone. Everyone else gets a plain header. */
export function Layout({ me, children }: { me: Staff | null | undefined; children: ReactNode }) {
  const staff = me && isModerator(me) ? me : null;
  return (
    <div className={`flex min-h-screen flex-col ${staff ? 'md:flex-row' : ''}`}>
      {staff ? <Sidebar me={staff} /> : <header className="border-b border-line bg-surface px-4 py-3">{brand}</header>}
      {/* `min-w-0` lets a wide table scroll inside this column instead of stretching the page. */}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
