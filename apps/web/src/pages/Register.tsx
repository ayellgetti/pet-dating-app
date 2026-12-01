import { api, useForm } from '@pet/client';
import { isAdult, registerSchema } from '@pet/types';
import { Alert, Button, Checkbox, Page, PasswordField, TextField } from '@pet/ui';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AuthHeading } from '../AuthHeading';

const legalLink = (path: string, label: string) => (
  // A new tab, so reading it does not throw away what has been typed.
  <a className="font-medium text-primary-strong underline" href={`/legal/${path}`} target="_blank" rel="noopener">
    {label} (opens in a new tab)
  </a>
);

export function Register() {
  // Compared on this screen only: the server is sent one password.
  const repeated = useRef('');
  // A local server can be set to skip email verification, and says so in its answer.
  const [ready, setReady] = useState(false);
  const form = useForm({
    schema: registerSchema,
    read: (data) => {
      repeated.current = String(data.get('confirmPassword') ?? '');
      return {
        email: data.get('email'),
        password: data.get('password'),
        displayName: data.get('displayName'),
        dateOfBirth: data.get('dateOfBirth'),
        acceptTerms: data.get('acceptTerms') === 'on',
        acceptPrivacy: data.get('acceptPrivacy') === 'on',
        acceptCommunityRules: data.get('acceptCommunityRules') === 'on',
      };
    },
    check: (input): Record<string, string> => ({
      ...(input.password === repeated.current ? {} : { confirmPassword: 'The two passwords are not the same.' }),
      ...(isAdult(input.dateOfBirth) ? {} : { dateOfBirth: 'You must be 18 or older to create an account.' }),
    }),
    send: (input) => api<{ message: string; verified?: boolean }>('/auth/register', input),
    onSuccess: (answer) => setReady(!!answer.verified),
  });

  if (form.done && ready) {
    return (
      <Page title="You can log in">
        <Alert tone="success">If the details are valid, your account is ready. No email is needed.</Alert>
        <Link className="flex min-h-12 items-center justify-center rounded-full bg-primary font-semibold text-surface" to="/login">
          Log in
        </Link>
      </Page>
    );
  }

  if (form.done) {
    return (
      <Page title="Check your email">
        <Alert tone="success">If the details are valid, we have sent an email with next steps.</Alert>
        <p>
          Open the link in that email to verify your account, then <Link className="underline" to="/login">log in</Link>.
        </p>
      </Page>
    );
  }

  return (
    <Page title="Sign up" heading={<AuthHeading name="Sign up" title="Create an account" text="PET Dating App is for adult pet owners." />}>
      <form className="flex flex-col gap-4" onSubmit={form.onSubmit} noValidate>
        <TextField label="Your name" hideLabel name="displayName" autoComplete="name" required error={form.errors.displayName} />
        <TextField label="Email" hideLabel name="email" type="email" autoComplete="email" required error={form.errors.email} />
        <PasswordField label="Password" hideLabel name="password" autoComplete="new-password" required hint="At least 10 characters." error={form.errors.password} />
        <PasswordField label="Re-enter password" hideLabel reveals="repeated password" name="confirmPassword" autoComplete="new-password" required error={form.errors.confirmPassword} />
        <TextField label="Date of birth" name="dateOfBirth" type="date" autoComplete="bday" required hint="Used to check that you are 18 or older. It is never shown to others." error={form.errors.dateOfBirth} />
        <div>
          <Checkbox name="acceptTerms" error={form.errors.acceptTerms}>
            I accept the {legalLink('terms', 'terms')}
          </Checkbox>
          <Checkbox name="acceptPrivacy" error={form.errors.acceptPrivacy}>
            I accept the {legalLink('privacy', 'privacy notice')}
          </Checkbox>
          <Checkbox name="acceptCommunityRules" error={form.errors.acceptCommunityRules}>
            I accept the {legalLink('community-rules', 'community rules')}
          </Checkbox>
        </div>
        {form.failure && <Alert tone="error">{form.failure.message}</Alert>}
        <Button type="submit" loading={form.pending}>
          Create account
        </Button>
      </form>
      <p className="text-center text-muted">
        Already have an account? <Link className="font-semibold text-primary-strong underline" to="/login">Log in</Link>
      </p>
    </Page>
  );
}
