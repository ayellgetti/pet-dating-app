import { api, Loaded, setSession, useOnline } from '@pet/client';
import { Alert, Button, Page } from '@pet/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Link, Navigate, NavLink, Route, Routes } from 'react-router-dom';
import { Audit } from './pages/Audit';
import { DeletionRequests } from './pages/DeletionRequests';
import { Login } from './pages/Login';
import { Media } from './pages/Media';
import { ReportDetail, Reports } from './pages/Reports';
import { isAdmin, isModerator, useMe, type Staff } from './session';

function SignOut() {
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

function RequireStaff({ allow, children }: { allow: (me: Staff) => boolean; children: ReactNode }) {
  const me = useMe();
  return (
    <Loaded query={me} title="PET Moderation">
      {(staff) => {
        if (!staff) return <Navigate to="/login" replace />;
        if (!allow(staff)) {
          return (
            <Page title="No access">
              <Alert tone="info">Your account does not have access to this page. Roles are granted on the server.</Alert>
              <SignOut />
            </Page>
          );
        }
        return <>{children}</>;
      }}
    </Loaded>
  );
}

export function App() {
  const online = useOnline();
  const me = useMe().data;
  const links = me && isModerator(me) ? [['/reports', 'Reports'], ['/media', 'Photos'], ...(isAdmin(me) ? [['/deletion-requests', 'Deletion requests'], ['/audit', 'Audit log']] : [])] : [];
  const moderator = (page: ReactNode) => <RequireStaff allow={isModerator}>{page}</RequireStaff>;

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex flex-wrap items-center gap-4 border-b border-border bg-surface px-4 py-3">
        <Link to="/" className="text-lg font-bold text-primary">
          PET Moderation
        </Link>
        {links.length > 0 && (
          <nav aria-label="Main" className="flex flex-wrap gap-2">
            {links.map(([to, label]) => (
              <NavLink key={to} to={to!} className={({ isActive }) => `flex min-h-11 items-center whitespace-nowrap px-2 ${isActive ? 'font-bold text-primary underline' : ''}`}>
                {label}
              </NavLink>
            ))}
          </nav>
        )}
        {links.length > 0 && (
          <span className="ml-auto flex items-center gap-3">
            <span className="text-sm text-muted">{me!.email}</span>
            <SignOut />
          </span>
        )}
      </header>
      {!online && (
        <p role="status" className="bg-accent px-4 py-2 text-center font-medium">
          You are offline. Changes will fail until you reconnect.
        </p>
      )}
      <Routes>
        <Route path="/" element={<Navigate to="/reports" replace />} />
        <Route path="/login" element={<Login />} />
        <Route path="/reports" element={moderator(<Reports />)} />
        <Route path="/reports/:reportId" element={moderator(<ReportDetail />)} />
        <Route path="/media" element={moderator(<Media />)} />
        <Route path="/deletion-requests" element={<RequireStaff allow={isAdmin}><DeletionRequests /></RequireStaff>} />
        <Route path="/audit" element={<RequireStaff allow={isAdmin}><Audit /></RequireStaff>} />
        <Route
          path="*"
          element={
            <Page title="Page not found">
              <p>
                <Link className="underline" to="/">Go to the report queue</Link>
              </p>
            </Page>
          }
        />
      </Routes>
    </div>
  );
}
