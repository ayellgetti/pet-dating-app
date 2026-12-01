import { api, useForm, words } from '@pet/client';
import { updateMeSchema } from '@pet/types';
import { Alert, Button, Card, Page, TextField } from '@pet/ui';
import { useQueryClient } from '@tanstack/react-query';
import { isAdmin, useMe, type Staff } from '../session';

export function Profile() {
  // Only reached by someone signed in as staff.
  const me = useMe().data!;
  const client = useQueryClient();
  const form = useForm({
    schema: updateMeSchema,
    read: (data) => ({ displayName: data.get('displayName') }),
    send: (input) => api<Staff>('/me', input, 'PATCH'),
    onSuccess: (saved) => client.setQueryData(['me'], saved),
  });
  return (
    <Page title="Your profile" wide>
      <Card title="Account">
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[8rem_1fr]">
          <dt className="text-muted">Email</dt>
          <dd className="break-all">{me.email}</dd>
          <dt className="text-muted">Role</dt>
          <dd>{isAdmin(me) ? 'Administrator' : 'Moderator'}</dd>
          <dt className="text-muted">Status</dt>
          <dd>{words(me.status)}</dd>
        </dl>
        <p className="text-sm text-muted">Roles are granted on the server. The email cannot be changed here.</p>
      </Card>
      <Card title="Name">
        <form className="flex flex-col gap-3" onSubmit={form.onSubmit} noValidate>
          <TextField label="Your name" name="displayName" autoComplete="name" defaultValue={me.displayName} error={form.errors.displayName} />
          {form.failure && <Alert tone="error">{form.failure.message}</Alert>}
          {form.done && <Alert tone="success">Your name is saved.</Alert>}
          <Button type="submit" loading={form.pending} className="self-start">
            Save name
          </Button>
        </form>
      </Card>
    </Page>
  );
}
