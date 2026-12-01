import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { open, owner } from './helpers';

const type = async (user: ReturnType<typeof userEvent.setup>, label: string | RegExp, value: string) =>
  user.type(screen.getByLabelText(label), value);

async function fillRegistration(user: ReturnType<typeof userEvent.setup>, dateOfBirth: string) {
  await type(user, 'Email', 'asha@example.test');
  await type(user, 'Password', 'correct-horse-1');
  await type(user, 'Re-enter password', 'correct-horse-1');
  await type(user, 'Your name', 'Asha');
  await type(user, 'Date of birth', dateOfBirth);
  for (const name of [/terms/, /privacy notice/, /community rules/]) await user.click(screen.getByRole('checkbox', { name }));
}

test('a signed-out visitor is welcomed, with ways to log in or sign up', async () => {
  open('/');
  expect(await screen.findByRole('heading', { name: 'Find friends for your pet' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Log in' }).getAttribute('href')).toBe('/login');
  expect(screen.getByRole('link', { name: 'Sign up' }).getAttribute('href')).toBe('/register');
  // The opening screen has no app bar of its own.
  expect(screen.queryByRole('link', { name: /PET Dating App/ })).toBeNull();
});

test('a signed-out visitor to a private page is sent to log in', async () => {
  open('/matches');
  expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Sign up with email' }).getAttribute('href')).toBe('/register');
  expect(screen.getByRole('link', { name: 'Back to start' }).getAttribute('href')).toBe('/');
});

test('the password can be shown and hidden again', async () => {
  const { user } = open('/login');
  const password = (await screen.findByLabelText('Password')) as HTMLInputElement;
  expect(password.type).toBe('password');
  await user.click(screen.getByRole('button', { name: 'Show password' }));
  expect(password.type).toBe('text');
  await user.click(screen.getByRole('button', { name: 'Hide password' }));
  expect(password.type).toBe('password');
});

test('two different passwords stop the sign-up', async () => {
  const { sent, user } = open('/register');
  await fillRegistration(user, '1990-05-01');
  await type(user, 'Re-enter password', 'x');
  await user.click(screen.getByRole('button', { name: 'Create account' }));
  expect(screen.getByText('The two passwords are not the same.')).toBeTruthy();
  expect(sent).toEqual([]);
});

test('an empty sign-up shows an error on each field, focuses the first, and sends nothing', async () => {
  const { sent, user } = open('/register');
  await user.click(screen.getByRole('button', { name: 'Create account' }));
  expect(screen.getByText('Enter a valid email address.')).toBeTruthy();
  expect(screen.getByText('You need to accept the community rules to continue.')).toBeTruthy();
  expect(screen.getByLabelText('Email').getAttribute('aria-invalid')).toBe('true');
  const first = screen.getByLabelText('Your name');
  await waitFor(() => expect(document.activeElement).toBe(first));
  expect(sent).toEqual([]);
});

test('an underage date of birth is stopped before anything is sent', async () => {
  const { sent, user } = open('/register');
  await fillRegistration(user, `${new Date().getUTCFullYear() - 10}-01-01`);
  await user.click(screen.getByRole('button', { name: 'Create account' }));
  expect(screen.getByText('You must be 18 or older to create an account.')).toBeTruthy();
  expect(sent).toEqual([]);
});

test('a valid sign-up sends exactly what the API expects', async () => {
  const { sent, user } = open('/register', { '/api/auth/register': { status: 202, body: { data: { message: 'ok' } } } });
  await fillRegistration(user, '1990-05-01');
  await user.click(screen.getByRole('button', { name: 'Create account' }));
  expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeTruthy();
  expect(sent).toEqual([
    {
      method: 'POST',
      path: '/api/auth/register',
      body: {
        email: 'asha@example.test',
        password: 'correct-horse-1',
        displayName: 'Asha',
        dateOfBirth: '1990-05-01',
        acceptTerms: true,
        acceptPrivacy: true,
        acceptCommunityRules: true,
      },
    },
  ]);
});

test('when the server verified the account at once, it says to log in, not to check email', async () => {
  const { user } = open('/register', { '/api/auth/register': { status: 202, body: { data: { message: 'ready', verified: true } } } });
  await fillRegistration(user, '1990-05-01');
  await user.click(screen.getByRole('button', { name: 'Create account' }));
  expect(await screen.findByRole('heading', { name: 'You can log in' })).toBeTruthy();
  expect(screen.queryByText(/we have sent an email/i)).toBeNull();
  expect(screen.getByRole('link', { name: 'Log in' }).getAttribute('href')).toBe('/login');
});

test('a server error is announced and what was typed is kept', async () => {
  const { user } = open('/login', {
    '/api/auth/login': { status: 401, body: { error: { code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect.' } } },
  });
  await type(user, 'Email', 'asha@example.test');
  await type(user, 'Password', 'wrong');
  await user.click(screen.getByRole('button', { name: 'Log in' }));
  expect((await screen.findByRole('alert')).textContent).toContain('Email or password is incorrect.');
  expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('asha@example.test');
});

test('logging in shows the home page, and signing out returns to the welcome', async () => {
  const { user } = open('/login', {
    '/api/auth/login': { status: 200, body: { data: owner } },
    '/api/auth/logout': { status: 204 },
  });
  await type(user, 'Email', owner.email);
  await type(user, 'Password', 'correct-horse-1');
  await user.click(screen.getByRole('button', { name: 'Log in' }));
  expect(await screen.findByRole('heading', { name: 'Hello, Asha' })).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Sign out' }));
  expect(await screen.findByRole('heading', { name: 'Find friends for your pet' })).toBeTruthy();
});

test('an unverified owner is told how to verify', async () => {
  open('/', { '/api/me': { status: 200, body: { data: { ...owner, emailVerified: false, status: 'PENDING_VERIFICATION' } } } });
  expect(await screen.findByText(/Verify your email to make changes/)).toBeTruthy();
});

test('verifying sends the link token together with the password', async () => {
  const token = 'a'.repeat(43);
  const { sent, user } = open(`/verify-email?token=${token}`, { '/api/auth/verify-email': { status: 200, body: { data: {} } } });
  await type(user, 'Password', 'correct-horse-1');
  await user.click(screen.getByRole('button', { name: 'Verify email' }));
  expect(await screen.findByRole('heading', { name: 'Email verified' })).toBeTruthy();
  await waitFor(() => expect(document.title).toBe('Email verified · PET Dating App'));
  expect(sent[0]?.body).toEqual({ token, password: 'correct-horse-1' });
});

test('a link without a token explains itself', () => {
  open('/reset-password');
  expect(screen.getByRole('alert').textContent).toContain('This link is incomplete.');
});

test('a network failure is reported, with a way to retry', async () => {
  open('/', { '/api/me': { status: 0 } });
  expect((await screen.findByRole('alert')).textContent).toContain('We could not reach the server.');
  expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
});
