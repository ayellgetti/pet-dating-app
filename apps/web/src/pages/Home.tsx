import { api, setSession } from '@pet/client';
import { Alert, Button, Card, Page } from '@pet/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { EditingNotice } from '../common';
import { type Me } from '../session';

export function Home({ me }: { me: Me }) {
  const client = useQueryClient();
  const signOut = useMutation({
    mutationFn: () => api('/auth/logout', {}),
    onSuccess: () => setSession(client, null),
  });

  return (
    <Page title={`Hello, ${me.displayName}`}>
      <p>Signed in as {me.email}.</p>
      <EditingNotice me={me} />
      {me.status === 'RESTRICTED' && <Alert tone="info">Your account is restricted. Some features are unavailable.</Alert>}
      <Card title="Two separate ways to connect">
        <p><strong>Social:</strong> playdates and companionship for your pet.</p>
        <p><strong>Breeding:</strong> responsible enquiries only.</p>
        <p>You can record either on a pet. Social pets can find each other, chat, and plan meetups in public places.</p>
        <Link className="flex min-h-12 items-center justify-center rounded-full bg-primary font-semibold text-surface shadow-lift" to="/discover">
          Discover pets near you
        </Link>
        <Link className="flex min-h-12 items-center justify-center rounded-full border border-border font-semibold" to="/pets">
          Manage your pets
        </Link>
      </Card>
      {signOut.isError && <Alert tone="error">{signOut.error.message}</Alert>}
      <Button variant="secondary" onClick={() => signOut.mutate()} loading={signOut.isPending}>
        Sign out
      </Button>
    </Page>
  );
}
