import { useOnline } from '@pet/client';
import { Link, NavLink, Route, Routes } from 'react-router-dom';
import { RequireOwner } from './common';
import { Discover, Saved } from './pages/Discover';
import { ForgotPassword, ResetPassword, VerifyEmail } from './pages/EmailLinks';
import { Home } from './pages/Home';
import { Legal } from './pages/Legal';
import { Login } from './pages/Login';
import { Chat, Matches } from './pages/Matches';
import { Meetups, NewMeetup } from './pages/Meetups';
import { NotFound } from './pages/NotFound';
import { Notifications, useUnread } from './pages/Notifications';
import { PetDetail } from './pages/PetDetail';
import { NewPet, Pets } from './pages/Pets';
import { Profile } from './pages/Profile';
import { Register } from './pages/Register';
import { OwnerProfilePage, Report, Safety } from './pages/Safety';
import { useMe } from './session';

// Five fit a narrow screen. The app name in the header leads home; messages live inside matches.
const NAV = [
  ['/discover', 'Discover'],
  ['/matches', 'Matches'],
  ['/pets', 'My pets'],
  ['/profile', 'Profile'],
  ['/safety', 'Safety'],
] as const;

export function App() {
  const online = useOnline();
  const me = useMe().data;
  const signedIn = !!me;
  const active = me?.status === 'ACTIVE';
  const unread = useUnread(active).data?.length;

  // The padding leaves room on narrow screens for the fixed navigation bar.
  return (
    <div className={`flex min-h-screen flex-col ${signedIn ? 'pb-14 sm:pb-0' : ''}`}>
      <header className="flex items-center justify-between gap-3 border-b border-border bg-surface px-4 py-3">
        <Link to="/" className="text-lg font-bold text-primary">
          PET Dating App
        </Link>
        {active && (
          <NavLink to="/notifications" className="flex min-h-11 items-center underline">
            Notifications{unread ? <span className="ml-1 font-bold text-primary">({unread} new)</span> : null}
          </NavLink>
        )}
      </header>
      {signedIn && (
        <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-10 flex border-t border-border bg-surface sm:static sm:justify-center sm:border-b sm:border-t-0">
          {NAV.map(([to, label]) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) => `flex min-h-14 flex-1 items-center justify-center px-1 text-center text-sm sm:flex-none sm:px-4 sm:text-base ${isActive ? 'font-bold text-primary underline' : ''}`}
            >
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
        <Routes>
          <Route path="/" element={<RequireOwner>{(me) => <Home me={me} />}</RequireOwner>} />
          <Route path="/discover" element={<RequireOwner>{(me) => <Discover me={me} />}</RequireOwner>} />
          <Route path="/saved" element={<RequireOwner>{(me) => <Saved me={me} />}</RequireOwner>} />
          <Route path="/matches" element={<RequireOwner>{(me) => <Matches me={me} />}</RequireOwner>} />
          <Route path="/matches/:matchId" element={<RequireOwner>{(me) => <Chat me={me} />}</RequireOwner>} />
          <Route path="/matches/:matchId/meetup" element={<RequireOwner>{(me) => <NewMeetup me={me} />}</RequireOwner>} />
          <Route path="/notifications" element={<RequireOwner>{(me) => <Notifications me={me} />}</RequireOwner>} />
          <Route path="/meetups" element={<RequireOwner>{(me) => <Meetups me={me} />}</RequireOwner>} />
          <Route path="/profile" element={<RequireOwner>{(me) => <Profile me={me} />}</RequireOwner>} />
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
      </div>
      <footer className="flex flex-wrap justify-center gap-x-4 border-t border-border px-4 py-3 text-sm">
        <Link className="py-2 underline" to="/legal/terms">Terms</Link>
        <Link className="py-2 underline" to="/legal/privacy">Privacy</Link>
        <Link className="py-2 underline" to="/legal/community-rules">Community rules</Link>
      </footer>
    </div>
  );
}
