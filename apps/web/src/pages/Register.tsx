import { api, useForm } from '@pet/client';
import { isAdult, registerSchema } from '@pet/types';
import { Alert, Button, Checkbox, Page, TextField } from '@pet/ui';
import { Link } from 'react-router-dom';
import { Hero } from '../Hero';

const legalLink = (path: string, label: string) => (
  // A new tab, so reading it does not throw away what has been typed.
  <a className="font-medium underline" href={`/legal/${path}`} target="_blank" rel="noopener">
    {label} (opens in a new tab)
  </a>
);

export function Register() {
  const form = useForm({
    schema: registerSchema,
    checkboxes: ['acceptTerms', 'acceptPrivacy', 'acceptCommunityRules'],
    check: (input): Record<string, string> =>
      isAdult(input.dateOfBirth) ? {} : { dateOfBirth: 'You must be 18 or older to create an account.' },
    send: (input) => api<{ message: string }>('/auth/register', input),
  });

  if (form.done) {
    return (
      <Page title="Check your email">
        <Alert tone="success">If the details are valid, we have sent an email with next steps.</Alert>
        <p>
          Open the link in that email to verify your account, then <Link className="underline" to="/login">sign in</Link>.
        </p>
      </Page>
    );
  }

  return (
    <>
      <Hero />
      <Page title="Create your account">
        <p className="text-center text-muted">PET Dating App is for adult pet owners.</p>
        <form className="flex flex-col gap-4" onSubmit={form.onSubmit} noValidate>
          <TextField label="Email" name="email" type="email" autoComplete="email" required error={form.errors.email} />
          <TextField label="Password" name="password" type="password" autoComplete="new-password" required hint="At least 10 characters." error={form.errors.password} />
          <TextField label="Your name" name="displayName" autoComplete="name" required error={form.errors.displayName} />
          <TextField label="Date of birth" name="dateOfBirth" type="date" autoComplete="bday" required hint="Used to check that you are 18 or older. It is never shown to others." error={form.errors.dateOfBirth} />
          <Checkbox name="acceptTerms" error={form.errors.acceptTerms}>
            I accept the {legalLink('terms', 'terms')}
          </Checkbox>
          <Checkbox name="acceptPrivacy" error={form.errors.acceptPrivacy}>
            I accept the {legalLink('privacy', 'privacy notice')}
          </Checkbox>
          <Checkbox name="acceptCommunityRules" error={form.errors.acceptCommunityRules}>
            I accept the {legalLink('community-rules', 'community rules')}
          </Checkbox>
          {form.failure && <Alert tone="error">{form.failure.message}</Alert>}
          <Button type="submit" loading={form.pending}>
            Create account
          </Button>
        </form>
        <p>
          Already have an account? <Link className="underline" to="/login">Sign in</Link>
        </p>
      </Page>
    </>
  );
}
