import { api, setSession, useForm } from '@pet/client';
import { loginSchema } from '@pet/types';
import { Alert, Button, Page, TextField } from '@pet/ui';
import { useQueryClient } from '@tanstack/react-query';
import { Navigate } from 'react-router-dom';
import { useMe, type Staff } from '../session';

export function Login() {
  const client = useQueryClient();
  const me = useMe();
  const form = useForm({
    schema: loginSchema,
    messages: { password: 'Enter your password.' },
    send: (input) => api<Staff>('/auth/login', input),
    onSuccess: (user) => setSession(client, user),
  });

  if (me.data) return <Navigate to="/reports" replace />;

  return (
    <Page title="Staff sign in">
      <p>For moderators and administrators.</p>
      <form className="flex flex-col gap-4" onSubmit={form.onSubmit} noValidate>
        <TextField label="Email" name="email" type="email" autoComplete="email" error={form.errors.email} />
        <TextField label="Password" name="password" type="password" autoComplete="current-password" error={form.errors.password} />
        {form.failure && <Alert tone="error">{form.failure.message}</Alert>}
        <Button type="submit" loading={form.pending}>
          Sign in
        </Button>
      </form>
    </Page>
  );
}
