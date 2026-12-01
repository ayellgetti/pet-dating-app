import { api, setSession } from '@pet/client';
import { Alert, Button } from '@pet/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Dropdown } from './Dropdown';
import { Notifications } from './Notifications';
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

/** Line icons on a 24px grid, as in the owner app. Decorative: a name always goes with them. */
const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 shrink-0" aria-hidden="true">
    <path d={d} />
  </svg>
);
const ICONS = {
  dashboard: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  reports: 'M5 21V4h13l-2.5 4.5L18 13H5',
  photos: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9h.01',
  deletion: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2.5 20c1-3.5 3.5-5.5 6.5-5.5s5.500 2 6.500 5.500M16 9h6',
  audit: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  panel: 'M4 4h16v16H4zM9.5 4v16',
  menu: 'M4 7h16M4 12h16M4 17h16',
};

type Item = [to: string, label: string, icon: keyof typeof ICONS];

/** What to show. The API checks the role again on every request. */
const menuFor = (me: Staff): [name: string, items: Item[]][] => {
  const manage: Item[] = [
    ['/reports', 'Reports', 'reports'],
    ['/media', 'Photos', 'photos'],
  ];
  if (!isAdmin(me)) return [['Manage', manage]];
  return [
    ['Manage', [['/dashboard', 'Dashboard', 'dashboard'], ...manage]],
    [
      'Administration',
      [
        ['/deletion-requests', 'Deletion requests', 'deletion'],
        ['/audit', 'Audit log', 'audit'],
      ],
    ],
  ];
};

const PAGES: Record<string, string> = {
  dashboard: 'Dashboard',
  reports: 'Reports',
  media: 'Photos',
  'deletion-requests': 'Deletion requests',
  audit: 'Audit log',
  profile: 'Your profile',
  password: 'Change password',
};

function Breadcrumbs() {
  const [section = '', id] = useLocation().pathname.split('/').filter(Boolean);
  const page = PAGES[section] ?? 'Page not found';
  const trail: [label: string, to?: string][] = [['Home', '/'], ...(id ? ([[page, `/${section}`], ['Case']] as [string, string?][]) : ([[page]] as [string][]))];
  return (
    <nav aria-label="Breadcrumb" className="hidden min-w-0 sm:block">
      <ol className="flex items-center gap-2 text-sm">
        {trail.map(([label, to], index) => (
          <li key={label} className="flex items-center gap-2">
            {index > 0 && (
              <span aria-hidden="true" className="text-muted">
                ›
              </span>
            )}
            {to ? (
              <Link to={to} className="flex min-h-11 items-center text-muted hover:underline">
                {label}
              </Link>
            ) : (
              <span aria-current="page" className="font-semibold">
                {label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

const Brand = ({ narrow = false }: { narrow?: boolean }) => (
  <Link to="/" className="flex min-h-11 items-center gap-2 whitespace-nowrap font-bold text-primary">
    <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary text-surface">
      <Icon d="M12 20S4 15.500 4 9.500a4 4 0 0 1 8-1.500 4 4 0 0 1 8 1.500c0 6-8 10.500-8 10.500z" />
    </span>
    <span className={narrow ? 'sr-only' : ''}>PET Moderation</span>
  </Link>
);

const NARROW = 'pet-crm-narrow-menu';

/**
 * Staff get the admin layout: a menu down the side (behind a button on a phone), and a bar with where they are and who they are.
 * Everyone else gets a plain header. The page stays in the same place in both, so learning who someone is does not reload it.
 */
export function Layout({ me, children }: { me: Staff | null | undefined; children: ReactNode }) {
  const staff = me && isModerator(me) ? me : null;
  const { key } = useLocation();
  // Remembers which page the phone menu was opened on, so any navigation closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === key;
  const button = useRef<HTMLButtonElement>(null);
  const [narrow, setNarrow] = useState(() => localStorage.getItem(NARROW) === 'yes');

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

  const name = staff?.displayName || staff?.email || '';
  const role = staff && isAdmin(staff) ? 'Administrator' : 'Moderator';
  // Only a wide screen can be narrow: the phone menu always shows the names.
  const hidden = narrow ? 'md:sr-only' : '';

  return (
    <div className={`flex min-h-screen flex-col ${staff ? 'md:grid md:grid-cols-[auto_minmax(0,1fr)] md:grid-rows-[auto_1fr]' : ''}`}>
      {staff ? (
        <header className="relative flex min-h-16 items-center gap-3 border-b border-line bg-surface px-4 md:col-start-2 md:row-start-1 md:px-6">
          <button
            ref={button}
            type="button"
            aria-label="Menu"
            aria-expanded={open}
            aria-controls="admin-menu"
            onClick={() => setOpenOn(open ? null : key)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border aria-expanded:bg-primary-soft md:hidden"
          >
            <Icon d={ICONS.menu} />
          </button>
          <Breadcrumbs />
          <div className="ml-auto flex min-w-0 items-center gap-2 py-2">
            <Notifications />
            <Dropdown
              label={`Account menu for ${name}, ${role}`}
              panel="Account"
              trigger={
                <>
                  <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-soft font-bold text-primary-strong">
                    {name.charAt(0).toUpperCase()}
                  </span>
                  <span className="hidden min-w-0 pr-3 text-left text-sm leading-tight sm:block">
                    <span className="block max-w-40 truncate font-semibold">{name}</span>
                    <span className="block text-muted">{role}</span>
                  </span>
                </>
              }
            >
              <p className="border-b border-line px-3 py-2 text-sm">
                <span className="block font-semibold">{name}</span>
                <span className="block break-all text-muted">{staff.email}</span>
              </p>
              <ul className="py-1">
                {(
                  [
                    ['/profile', 'Profile'],
                    ['/password', 'Change password'],
                  ] as const
                ).map(([to, label]) => (
                  <li key={to}>
                    <Link to={to} className="flex min-h-11 items-center rounded-xl px-3 hover:bg-primary-soft">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="flex flex-col gap-2 border-t border-line p-1 pt-2">
                <SignOut />
              </div>
            </Dropdown>
          </div>
        </header>
      ) : (
        <header className="border-b border-line bg-surface px-4 py-3">
          <Brand />
        </header>
      )}
      {staff && (
        <aside
          id="admin-menu"
          className={`${open ? 'flex' : 'hidden'} flex-col border-b border-line bg-surface md:sticky md:top-0 md:col-start-1 md:row-span-2 md:row-start-1 md:flex md:h-screen md:overflow-y-auto md:border-b-0 md:border-r ${narrow ? 'md:w-20' : 'md:w-64'}`}
        >
          <div className={`hidden min-h-16 items-center gap-2 border-b border-line px-4 md:flex ${narrow ? 'md:flex-col md:justify-center md:py-2' : 'justify-between'}`}>
            <Brand narrow={narrow} />
            <button
              type="button"
              aria-label={narrow ? 'Widen the menu' : 'Narrow the menu'}
              onClick={() => {
                localStorage.setItem(NARROW, narrow ? 'no' : 'yes');
                setNarrow(!narrow);
              }}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-primary-soft"
            >
              <Icon d={ICONS.panel} />
            </button>
          </div>
          <nav aria-label="Main" className="flex flex-col divide-y divide-line px-3">
            {menuFor(staff).map(([group, items]) => (
              <div key={group} className="py-3">
                <p id={`menu-${group}`} className={`px-3 pb-1 text-xs font-semibold text-muted ${hidden}`}>
                  {group}
                </p>
                <ul aria-labelledby={`menu-${group}`} className="flex flex-col gap-1">
                  {items.map(([to, label, icon]) => (
                    <li key={to}>
                      <NavLink
                        to={to}
                        title={label}
                        className={({ isActive }) =>
                          `flex min-h-11 items-center gap-3 rounded-xl px-3 hover:bg-primary-soft ${narrow ? 'md:justify-center' : ''} ${isActive ? 'bg-primary-soft font-semibold text-primary-strong' : ''}`
                        }
                      >
                        <Icon d={ICONS[icon]} />
                        <span className={hidden}>{label}</span>
                      </NavLink>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </aside>
      )}
      {/* `min-w-0` lets a wide table scroll inside this column instead of stretching the page. */}
      <div className={`min-w-0 flex-1 ${staff ? 'md:col-start-2' : ''}`}>{children}</div>
    </div>
  );
}
