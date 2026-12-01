import { api, setSession, useForm } from '@pet/client';
import { loginSchema } from '@pet/types';
import { Alert, Button, Page, TextField } from '@pet/ui';
import { useQueryClient } from '@tanstack/react-query';
import { Link, Navigate } from 'react-router-dom';
import { useMe, type Me } from '../session';

export function Login() {
  const client = useQueryClient();
  const me = useMe();
  const form = useForm({
    schema: loginSchema,
    messages: { password: 'Enter your password.' },
    send: (input) => api<Me>('/auth/login', input),
    onSuccess: (user) => setSession(client, user),
  });

  if (me.data) return <Navigate to="/" replace />;

  return (
    <Page title="Sign in">
      <form className="flex flex-col gap-4" onSubmit={form.onSubmit} noValidate>
        <TextField label="Email" name="email" type="email" autoComplete="email" required error={form.errors.email} />
        <TextField label="Password" name="password" type="password" autoComplete="current-password" required error={form.errors.password} />
        {form.failure && <Alert tone="error">{form.failure.message}</Alert>}
        <Button type="submit" loading={form.pending}>
          Sign in
        </Button>
      </form>
      <p>
        <Link className="underline" to="/forgot-password">Forgot your password?</Link>
      </p>
      <p>
        New here? <Link className="underline" to="/register">Create an account</Link>
      </p>
    </Page>
  );
}
