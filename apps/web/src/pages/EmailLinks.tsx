// The two pages reached from emailed links, and the form that requests a reset link.
import { api, setSession, useForm } from '@pet/client';
import { emailOnlySchema, resetPasswordSchema, verifyEmailSchema } from '@pet/types';
import { Alert, Button, Page, TextField } from '@pet/ui';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';

const toSignIn = (
  <p>
    <Link className="underline" to="/login">Go to sign in</Link>
  </p>
);

function BrokenLink({ title }: { title: string }) {
  return (
    <Page title={title}>
      <Alert tone="error">This link is incomplete. Open it again from your email.</Alert>
      <p>
        <Link className="underline" to="/forgot-password">Send me a new link</Link>
      </p>
    </Page>
  );
}

export function VerifyEmail() {
  const token = useSearchParams()[0].get('token');
  const client = useQueryClient();
  const form = useForm({
    schema: verifyEmailSchema,
    messages: { password: 'Enter your password.', token: 'This link is invalid.' },
    send: (input) => api('/auth/verify-email', input),
    onSuccess: () => client.invalidateQueries({ queryKey: ['me'] }),
  });

  if (!token) return <BrokenLink title="Verify your email" />;
  if (form.done) {
    return (
      <Page title="Email verified">
        <Alert tone="success">Your email is verified.</Alert>
        {toSignIn}
      </Page>
    );
  }
  return (
    <Page title="Verify your email">
      <p>Enter the password you chose when you signed up. If you did not sign up, close this page.</p>
      <form className="flex flex-col gap-4" onSubmit={form.onSubmit} noValidate>
        <input type="hidden" name="token" value={token} />
        <TextField label="Password" name="password" type="password" autoComplete="current-password" required error={form.errors.password} />
        {(form.failure || form.errors.token) && <Alert tone="error">{form.failure?.message ?? form.errors.token}</Alert>}
        <Button type="submit" loading={form.pending}>
          Verify email
        </Button>
      </form>
      <p>
        Link expired or password forgotten? <Link className="underline" to="/forgot-password">Reset your password</Link>. That also
        verifies your email.
      </p>
    </Page>
  );
}

export function ForgotPassword() {
  const form = useForm({ schema: emailOnlySchema, send: (input) => api('/auth/forgot-password', input) });
  if (form.done) {
    return (
      <Page title="Check your email">
        <Alert tone="success">If the details are valid, we have sent an email with next steps.</Alert>
        {toSignIn}
      </Page>
    );
  }
  return (
    <Page title="Reset your password">
      <p>We will email you a link that works for one hour.</p>
      <form className="flex flex-col gap-4" onSubmit={form.onSubmit} noValidate>
        <TextField label="Email" name="email" type="email" autoComplete="email" required error={form.errors.email} />
        {form.failure && <Alert tone="error">{form.failure.message}</Alert>}
        <Button type="submit" loading={form.pending}>
          Send reset link
        </Button>
      </form>
      {toSignIn}
    </Page>
  );
}

export function ResetPassword() {
  const token = useSearchParams()[0].get('token');
  const client = useQueryClient();
  const form = useForm({
    schema: resetPasswordSchema,
    messages: { token: 'This link is invalid.' },
    send: (input) => api('/auth/reset-password', input),
    // The reset signs out every device, including this one.
    onSuccess: () => setSession(client, null),
  });

  if (!token) return <BrokenLink title="Choose a new password" />;
  if (form.done) {
    return (
      <Page title="Password changed">
        <Alert tone="success">Your password has been reset. Please sign in.</Alert>
        {toSignIn}
      </Page>
    );
  }
  return (
    <Page title="Choose a new password">
      <form className="flex flex-col gap-4" onSubmit={form.onSubmit} noValidate>
        <input type="hidden" name="token" value={token} />
        <TextField label="New password" name="password" type="password" autoComplete="new-password" required hint="At least 10 characters." error={form.errors.password} />
        {(form.failure || form.errors.token) && <Alert tone="error">{form.failure?.message ?? form.errors.token}</Alert>}
        <Button type="submit" loading={form.pending}>
          Change password
        </Button>
      </form>
      <p>
        <Link className="underline" to="/forgot-password">Send me a new link</Link>
      </p>
    </Page>
  );
}
