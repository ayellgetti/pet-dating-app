import { Loaded } from '@pet/client';
import { Alert } from '@pet/ui';
import type { ReactNode } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { canEdit, useMe, type Me } from './session';

/** Renders for a signed-in owner and sends everyone else to sign in. The API enforces access; this only steers. */
export function RequireOwner({ children }: { children: (me: Me) => ReactNode }) {
  const me = useMe();
  return (
    <Loaded query={me} title="PET Dating App">
      {(owner) => (owner ? children(owner) : <Navigate to="/login" replace />)}
    </Loaded>
  );
}

/** Says why changes are switched off, when they are. */
export function EditingNotice({ me }: { me: Me }) {
  if (canEdit(me)) return null;
  return (
    <Alert tone="info">
      {me.status === 'DELETION_REQUESTED' ? (
        'You have asked for this account to be deleted, so it can no longer be changed.'
      ) : (
        <>
          Verify your email to make changes. If the link has expired,{' '}
          <Link className="underline" to="/forgot-password">reset your password</Link>.
        </>
      )}
    </Alert>
  );
}
