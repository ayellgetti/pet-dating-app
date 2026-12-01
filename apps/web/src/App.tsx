import { Loaded, useOnline } from '@pet/client';
import { useState } from 'react';
import { Link, NavLink, Route, Routes, useMatch } from 'react-router-dom';
import { RequireOwner } from './common';
import { HeaderSlot } from './header';
import { Bell, Chat as ChatIcon, Compass, Paw, Person, Shield } from './icons';
import { Discover, Saved } from './pages/Discover';
import { ForgotPassword, ResetPassword, VerifyEmail } from './pages/EmailLinks';
import { Home } from './pages/Home';
import { Legal } from './pages/Legal';
import { Login } from './pages/Login';
import { Matched } from './pages/Matched';
import { Chat, Matches } from './pages/Matches';
import { Meetups, NewMeetup } from './pages/Meetups';
import { NotFound } from './pages/NotFound';
import { Notifications, useUnread } from './pages/Notifications';
import { PetDetail } from './pages/PetDetail';
import { NewPet, Pets } from './pages/Pets';
import { Profile } from './pages/Profile';
import { ProfileEdit } from './pages/ProfileEdit';
import { Register } from './pages/Register';
import { Welcome } from './pages/Welcome';
import { OwnerProfilePage, Report, Safety } from './pages/Safety';
import { useMe } from './session';

// Five fit a narrow screen, with the pets raised in the middle. The app name in the header leads home;
// messages live inside matches.
const NAV = [
  ['/discover', 'Discover', Compass],
  ['/matches', 'Matches', ChatIcon],
  ['/pets', 'My pets', Paw],
  ['/profile', 'Profile', Person],
  ['/safety', 'Safety', Shield],
] as const;

/** The first screen: the owner's home, or the welcome for everyone else. */
function Start() {
  return (
    <Loaded query={useMe()} title="PET Dating App">
      {(owner) => (owner ? <Home me={owner} /> : <Welcome />)}
    </Loaded>
  );
}

export function App() {
  const online = useOnline();
  const me = useMe().data;
  const signedIn = !!me;
  const active = me?.status === 'ACTIVE';
  const unread = useUnread(active).data?.length;
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null);

  // On a phone the chat gives its bottom edge to the writing bar, so the navigation and footer step aside.
  const inChat = !!useMatch('/matches/:matchId');
  // The welcome, log-in and sign-up screens carry their own headings, so the app bar steps aside.
  const atEntry = [useMatch('/'), useMatch('/login'), useMatch('/register')].some(Boolean) && !signedIn;
  const bottom = inChat ? 'hidden sm:flex' : 'flex';

  // The padding leaves room on narrow screens for the fixed navigation bar.
  return (
    <div className={`flex min-h-screen flex-col ${signedIn && !inChat ? 'pb-20 sm:pb-0' : ''}`}>
      {!atEntry && (
        <header className="flex items-center justify-between gap-3 bg-surface px-4 py-3 shadow-soft">
          <Link to="/" className="flex min-h-11 items-center gap-2 text-lg font-bold text-primary">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-surface">
              <Paw className="h-5 w-5" />
            </span>
            PET Dating App
          </Link>
          <div className="flex items-center">
            {active && (
              <NavLink to="/notifications" className="relative flex h-11 w-11 items-center justify-center rounded-full hover:bg-primary-soft">
                <Bell />
                <span className="sr-only">Notifications{unread ? ` (${unread} new)` : ''}</span>
                {unread ? (
                  <span aria-hidden="true" className="absolute right-0 top-0 min-w-5 rounded-full bg-primary px-1 text-center text-xs font-bold text-surface">
                    {unread}
                  </span>
                ) : null}
              </NavLink>
            )}
            <div ref={setHeaderSlot} className="contents" />
          </div>
        </header>
      )}
      {signedIn && (
        <nav
          aria-label="Main"
          className={`fixed inset-x-0 bottom-0 z-10 ${bottom} rounded-t-3xl bg-surface shadow-[0_-6px_24px_rgb(30_30_42/0.1)] sm:static sm:justify-center sm:gap-2 sm:rounded-none sm:border-t sm:border-line sm:py-1 sm:shadow-none`}
        >
          {NAV.map(([to, label, Icon]) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex min-h-16 flex-1 flex-col items-center justify-center gap-1 px-1 text-center text-xs sm:min-h-11 sm:flex-none sm:flex-row sm:gap-2 sm:rounded-full sm:px-4 sm:text-base ${isActive ? 'font-bold text-primary-strong sm:bg-primary-soft' : 'text-muted'}`
              }
            >
              <span
                className={
                  to === '/pets'
                    ? '-mt-7 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-surface shadow-lift sm:mt-0 sm:h-6 sm:w-6 sm:bg-transparent sm:text-inherit sm:shadow-none'
                    : ''
                }
              >
                <Icon />
              </span>
              {label}
            </NavLink>
          ))}
        </nav>
      )}
      {!online && (
        <p role="status" className="bg-accent px-4 py-2 text-center font-medium">
          You are offline. Anything you send will fail until you reconnect.
        </p>
      )}
      <div className="flex-1">
        <HeaderSlot.Provider value={headerSlot}>
          <Routes>
            <Route path="/" element={<Start />} />
            <Route path="/discover" element={<RequireOwner>{(me) => <Discover me={me} />}</RequireOwner>} />
            <Route path="/saved" element={<RequireOwner>{(me) => <Saved me={me} />}</RequireOwner>} />
            <Route path="/matches" element={<RequireOwner>{(me) => <Matches me={me} />}</RequireOwner>} />
            <Route path="/matches/:matchId" element={<RequireOwner>{(me) => <Chat me={me} />}</RequireOwner>} />
            <Route path="/matches/:matchId/matched" element={<RequireOwner>{(me) => <Matched me={me} />}</RequireOwner>} />
            <Route path="/matches/:matchId/meetup" element={<RequireOwner>{(me) => <NewMeetup me={me} />}</RequireOwner>} />
            <Route path="/notifications" element={<RequireOwner>{(me) => <Notifications me={me} />}</RequireOwner>} />
            <Route path="/meetups" element={<RequireOwner>{(me) => <Meetups me={me} />}</RequireOwner>} />
            <Route path="/profile" element={<RequireOwner>{(me) => <Profile me={me} />}</RequireOwner>} />
            <Route path="/profile/edit" element={<RequireOwner>{(me) => <ProfileEdit me={me} />}</RequireOwner>} />
            <Route path="/pets" element={<RequireOwner>{(me) => <Pets me={me} />}</RequireOwner>} />
            <Route path="/pets/new" element={<RequireOwner>{(me) => <NewPet me={me} />}</RequireOwner>} />
            <Route path="/pets/:petId" element={<RequireOwner>{(me) => <PetDetail me={me} />}</RequireOwner>} />
            <Route path="/safety" element={<RequireOwner>{(me) => <Safety me={me} />}</RequireOwner>} />
            <Route path="/report" element={<RequireOwner>{() => <Report />}</RequireOwner>} />
            <Route path="/owners/:ownerId" element={<RequireOwner>{(me) => <OwnerProfilePage me={me} />}</RequireOwner>} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/verify-email" element={<VerifyEmail />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/legal/:doc" element={<Legal />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </HeaderSlot.Provider>
      </div>
      <footer className={`${bottom} flex-wrap justify-center gap-x-4 border-t border-line px-4 py-3 text-sm text-muted`}>
        <Link className="py-2 underline" to="/legal/terms">Terms</Link>
        <Link className="py-2 underline" to="/legal/privacy">Privacy</Link>
        <Link className="py-2 underline" to="/legal/community-rules">Community rules</Link>
      </footer>
    </div>
  );
}
