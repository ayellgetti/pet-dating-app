import { api, useForm } from '@pet/client';
import { changePasswordSchema } from '@pet/types';
import { Alert, Button, Card, Page, PasswordField } from '@pet/ui';
import { useRef } from 'react';
import { useMe } from '../session';

export function Password() {
  const email = useMe().data!.email;
  const repeated = useRef('');
  const element = useRef<HTMLFormElement>(null);
  const form = useForm({
    schema: changePasswordSchema,
    read: (data) => {
      repeated.current = String(data.get('repeatPassword') ?? '');
      return { currentPassword: data.get('currentPassword'), newPassword: data.get('newPassword') };
    },
    check: (input): Record<string, string> => (input.newPassword === repeated.current ? {} : { repeatPassword: 'The two passwords are not the same.' }),
    messages: { currentPassword: 'Enter your current password.', newPassword: 'Use at least 10 characters, different from the current one.' },
    send: (input) => api('/me/password', input),
    // Passwords are not left sitting in the form.
    onSuccess: () => element.current?.reset(),
  });
  return (
    <Page title="Change password" wide>
      <Card title="Set a new password">
        <form ref={element} className="flex flex-col gap-3" onSubmit={form.onSubmit} noValidate>
          {/* Tells a password manager which account this is. */}
          <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
          <PasswordField label="Current password" reveals="current password" name="currentPassword" autoComplete="current-password" error={form.errors.currentPassword} />
          <PasswordField label="New password" reveals="new password" name="newPassword" autoComplete="new-password" hint="At least 10 characters." error={form.errors.newPassword} />
          <PasswordField label="Repeat new password" reveals="repeated password" name="repeatPassword" autoComplete="new-password" error={form.errors.repeatPassword} />
          <p className="text-sm text-muted">This also signs you out on every other device, including the owner app.</p>
          {form.failure && <Alert tone="error">{form.failure.message}</Alert>}
          {form.done && <Alert tone="success">Your password is changed. Other devices have been signed out.</Alert>}
          <Button type="submit" loading={form.pending} className="self-start">
            Change password
          </Button>
        </form>
      </Card>
    </Page>
  );
}
