import { LEGAL_DRAFTS } from '@pet/types';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigationType } from 'react-router-dom';
import { APP_URL } from './url';

/** The way around the site, shared by the top menu and the footer. A `#` link is a part of the start page. */
const MENU: [label: string, to: string][] = [
  ['How it works', '/#how-it-works'],
  ['Pets', '/#pets'],
  ['Safety', '/safety'],
  ['Questions', '/#questions'],
];

const brand = 'flex min-h-11 items-center text-lg font-bold text-primary';

/** The router does not scroll to `#` links, or back to the top on a new page, so this does. */
export function useScrollToSection() {
  const { pathname, hash, key } = useLocation();
  const action = useNavigationType();
  useEffect(() => {
    const target = hash ? document.getElementById(hash.slice(1)) : null;
    if (target) {
      target.scrollIntoView();
      // Keyboard and screen reader users continue from the section they chose.
      target.focus({ preventScroll: true });
    } else if (action !== 'POP') {
      // Going back keeps the browser's own scroll position.
      window.scrollTo(0, 0);
    }
  }, [pathname, hash, key, action]);
}

export function Header() {
  const { key } = useLocation();
  // Remembers which page the menu was opened on, so any navigation closes it.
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

  const item = 'flex min-h-12 items-center rounded-full px-3 font-semibold hover:bg-primary-soft md:min-h-11';

  return (
    <header className="sticky top-0 z-10 border-b border-line bg-surface">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center px-4 py-3">
        <Link to="/" className={brand}>
          PET Dating App
        </Link>
        <button
          ref={button}
          type="button"
          aria-expanded={open}
          aria-controls="site-menu"
          onClick={() => setOpenOn(open ? null : key)}
          className="ml-auto flex min-h-11 items-center rounded-full border border-border px-5 font-semibold aria-expanded:bg-primary-soft md:hidden"
        >
          Menu
        </button>
        <nav
          id="site-menu"
          aria-label="Main"
          className={`${open ? 'flex' : 'hidden'} max-h-[calc(100vh-5rem)] w-full flex-col gap-1 overflow-y-auto pt-3 md:ml-auto md:flex md:w-auto md:flex-row md:items-center md:pt-0`}
        >
          {MENU.map(([label, to]) =>
            to.includes('#') ? (
              <Link key={to} to={to} className={item}>
                {label}
              </Link>
            ) : (
              <NavLink key={to} to={to} className={({ isActive }) => `${item} ${isActive ? 'bg-primary-soft text-primary-strong' : ''}`}>
                {label}
              </NavLink>
            ),
          )}
          <a className={`${item} md:ml-4`} href={`${APP_URL}/login`}>
            Log in
          </a>
          <a
            className="flex min-h-12 items-center justify-center rounded-full bg-primary px-5 font-semibold text-surface hover:bg-primary-strong md:min-h-11"
            href={`${APP_URL}/register`}
          >
            Sign up
          </a>
        </nav>
      </div>
    </header>
  );
}

export function Footer() {
  const link = 'flex min-h-11 items-center underline-offset-4 hover:underline';
  return (
    <footer className="border-t border-line bg-surface text-sm">
      <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-8 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <p className={brand}>PET Dating App</p>
          <p className="max-w-[34ch] text-muted">Social meetups for pet owners in India. Still in development.</p>
        </div>
        <nav aria-label="Explore">
          <h2 className="font-semibold">Explore</h2>
          {MENU.map(([label, to]) => (
            <Link key={to} to={to} className={link}>
              {label}
            </Link>
          ))}
        </nav>
        <nav aria-label="Your account">
          <h2 className="font-semibold">Your account</h2>
          <a className={link} href={`${APP_URL}/login`}>
            Log in
          </a>
          <a className={link} href={`${APP_URL}/register`}>
            Sign up
          </a>
        </nav>
        <nav aria-label="Legal">
          <h2 className="font-semibold">Legal</h2>
          {Object.entries(LEGAL_DRAFTS).map(([doc, { title }]) => (
            <Link key={doc} className={link} to={`/legal/${doc}`}>
              {title}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
