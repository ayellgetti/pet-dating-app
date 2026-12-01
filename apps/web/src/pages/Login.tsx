import { api, setSession, useForm } from '@pet/client';
import { loginSchema } from '@pet/types';
import { Alert, Button, Page, PasswordField, TextField } from '@pet/ui';
import { useQueryClient } from '@tanstack/react-query';
import { Link, Navigate } from 'react-router-dom';
import { AuthHeading } from '../AuthHeading';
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
    <Page title="Log in" heading={<AuthHeading name="Log in" title="Welcome back" text="Log in to continue." />}>
      <form className="flex flex-col gap-4" onSubmit={form.onSubmit} noValidate>
        <TextField label="Email" hideLabel name="email" type="email" autoComplete="email" required error={form.errors.email} />
        <PasswordField label="Password" hideLabel name="password" autoComplete="current-password" required error={form.errors.password} />
        <Link className="flex min-h-11 items-center self-start px-1 text-sm text-muted underline" to="/forgot-password">
          Forgot your password?
        </Link>
        {form.failure && <Alert tone="error">{form.failure.message}</Alert>}
        <Button type="submit" loading={form.pending}>
          Log in
        </Button>
      </form>
      <p className="flex items-center gap-3 text-sm text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">or</p>
      <Link className="flex min-h-12 items-center justify-center rounded-full border border-border font-semibold" to="/register">
        Sign up with email
      </Link>
    </Page>
  );
}
