import { Loaded, useOnline } from '@pet/client';
import { Alert, Page } from '@pet/ui';
import type { ReactNode } from 'react';
import { Link, Navigate, Route, Routes } from 'react-router-dom';
import { Layout, SignOut } from './Layout';
import { Audit } from './pages/Audit';
import { Dashboard } from './pages/Dashboard';
import { DeletionRequests } from './pages/DeletionRequests';
import { Login } from './pages/Login';
import { Media } from './pages/Media';
import { Password } from './pages/Password';
import { Profile } from './pages/Profile';
import { ReportDetail, Reports } from './pages/Reports';
import { isAdmin, isModerator, useMe, type Staff } from './session';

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
  const moderator = (page: ReactNode) => <RequireStaff allow={isModerator}>{page}</RequireStaff>;

  return (
    <Layout me={me}>
      {!online && (
        <p role="status" className="bg-accent px-4 py-2 text-center font-medium">
          You are offline. Changes will fail until you reconnect.
        </p>
      )}
      <Routes>
        {/* An administrator starts on the dashboard, a moderator on the queue. */}
        <Route path="/" element={moderator(<Navigate to={me && isAdmin(me) ? '/dashboard' : '/reports'} replace />)} />
        <Route path="/dashboard" element={<RequireStaff allow={isAdmin}><Dashboard /></RequireStaff>} />
        <Route path="/login" element={<Login />} />
        <Route path="/reports" element={moderator(<Reports />)} />
        <Route path="/reports/:reportId" element={moderator(<ReportDetail />)} />
        <Route path="/media" element={moderator(<Media />)} />
        <Route path="/profile" element={moderator(<Profile />)} />
        <Route path="/password" element={moderator(<Password />)} />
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
    </Layout>
  );
}
