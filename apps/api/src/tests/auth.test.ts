import { isAdult } from '@pet/types';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes, scryptSync } from 'node:crypto';
import { once } from 'node:events';
import { createServer, type AddressInfo } from 'node:net';
import { describe, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { prisma } from '../db';
import { adult, base, call, latestLinkToken, restartServer, useTestServer } from './helpers';

useTestServer();

describe('isAdult (UTC calendar dates)', () => {
  test('turns 18 on the birthday, not the day before', () => {
    assert.equal(isAdult('2008-12-01', new Date('2026-12-01T00:00:00Z')), true);
    assert.equal(isAdult('2008-12-02', new Date('2026-12-01T23:59:59Z')), false);
  });
  test('29 February birthdays count from 1 March in non-leap years', () => {
    assert.equal(isAdult('2008-02-29', new Date('2026-02-28T12:00:00Z')), false);
    assert.equal(isAdult('2008-02-29', new Date('2026-03-01T00:00:00Z')), true);
  });
});

describe('registration', () => {
  test('adult registers, stores consents, and gets a verification email', async () => {
    const res = await call('/auth/register', adult());
    assert.equal(res.status, 202);
    const user = await prisma.user.findUniqueOrThrow({ where: { email: 'owner@example.test' }, include: { consents: true } });
    assert.equal(user.status, 'PENDING_VERIFICATION');
    assert.equal(user.consents.length, 3);
    assert.ok(user.passwordHash.startsWith('scrypt$16384$8$5$'), 'OWASP-listed scrypt cost');
    assert.ok((await latestLinkToken('owner@example.test')).length > 20);
  });

  test('underage date of birth is rejected and nothing is stored', async () => {
    const d = new Date();
    const dob = `${d.getUTCFullYear() - 17}-01-01`;
    const res = await call('/auth/register', { ...adult(), dateOfBirth: dob });
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'AGE_REQUIREMENT');
    assert.equal(await prisma.user.count(), 0);
  });

  test('missing consent, unknown fields and bad email are validation errors', async () => {
    assert.equal((await call('/auth/register', { ...adult(), acceptTerms: false })).status, 400);
    assert.equal((await call('/auth/register', { ...adult(), role: 'ADMIN' })).status, 400);
    assert.equal((await call('/auth/register', { ...adult(), email: 'nope' })).status, 400);
  });

  test('duplicate email gets the same response and does not create a second account', async () => {
    const first = await call('/auth/register', adult());
    const second = await call('/auth/register', { ...adult('OWNER@example.test'), password: 'another-pass-2' });
    assert.equal(second.status, first.status);
    assert.deepEqual(second.body, first.body);
    assert.equal(await prisma.user.count(), 1);
  });

  test('if the email cannot be written, no half-made account is left', async (t) => {
    t.mock.method(console, 'error', () => {});
    await prisma.$executeRawUnsafe('ALTER TABLE email_outbox ADD CONSTRAINT test_outbox_down CHECK (false) NOT VALID');
    try {
      assert.equal((await call('/auth/register', adult())).status, 500);
    } finally {
      await prisma.$executeRawUnsafe('ALTER TABLE email_outbox DROP CONSTRAINT test_outbox_down');
    }
    assert.equal(await prisma.user.count(), 0);
    assert.equal(await prisma.authToken.count(), 0);
    assert.equal((await call('/auth/register', adult())).status, 202);
  });

  test('a name containing a zero character is a validation error', async () => {
    const res = await call('/auth/register', { ...adult(), displayName: 'As\u0000ha' });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  });

  test('spaces and capitals around an email are ignored, as phone autofill adds them', async () => {
    assert.equal((await call('/auth/register', adult('  Owner@Example.test '))).status, 202);
    assert.equal((await prisma.user.findFirstOrThrow()).email, 'owner@example.test');
    const login = await call('/auth/login', { email: ' owner@example.test ', password: 'correct-horse-1' });
    assert.equal(login.status, 200);
    assert.equal((await call('/auth/register', adult('not an email'))).status, 400);
  });

  test('the API response never contains the token or password hash', async () => {
    const res = await call('/auth/register', adult());
    const token = await latestLinkToken('owner@example.test');
    assert.ok(!JSON.stringify(res.body).includes(token));
    const login = await call('/auth/login', { email: 'owner@example.test', password: 'correct-horse-1' });
    assert.ok(!JSON.stringify(login.body).includes('scrypt'));
  });
});

describe('verification, login and sessions', () => {
  test('verify email activates the account; the link works once', async () => {
    await call('/auth/register', adult());
    const token = await latestLinkToken('owner@example.test');
    const body = { token, password: 'correct-horse-1' };
    assert.equal((await call('/auth/verify-email', body)).status, 200);
    assert.equal((await prisma.user.findFirstOrThrow()).status, 'ACTIVE');
    assert.equal((await call('/auth/verify-email', body)).status, 400);
  });

  test('the emailed link alone cannot verify: the account password is required', async () => {
    await call('/auth/register', adult());
    const token = await latestLinkToken('owner@example.test');
    assert.equal((await call('/auth/verify-email', { token })).status, 400);
    assert.equal((await call('/auth/verify-email', { token, password: 'someone-elses-pass' })).status, 401);
    assert.equal((await prisma.user.findFirstOrThrow()).status, 'PENDING_VERIFICATION');
    // A wrong password must not burn the link.
    assert.equal((await call('/auth/verify-email', { token, password: 'correct-horse-1' })).status, 200);
  });

  test('a sign-in that overlaps a password change leaves no session behind', async () => {
    await call('/auth/register', adult());
    let login: ReturnType<typeof call> | undefined;
    await prisma.$transaction(async (tx) => {
      await tx.user.updateMany({ data: { passwordHash: 'changed' } });
      await tx.session.deleteMany();
      // Starts while the change is uncommitted, so it still reads the old password hash.
      login = call('/auth/login', { email: 'owner@example.test', password: 'correct-horse-1' });
      // Long enough for the password check to finish, so the login is waiting on the row lock.
      await sleep(1500);
    });
    assert.equal((await login!).status, 401);
    assert.equal(await prisma.session.count(), 0);
  });

  test('login sets an httpOnly cookie, /me works, logout ends the session', async () => {
    await call('/auth/register', adult());
    const res = await fetch(`${base}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'owner@example.test', password: 'correct-horse-1' }),
    });
    const setCookie = res.headers.get('set-cookie') ?? '';
    assert.match(setCookie, /pet_session=/);
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=Lax/i);
    const cookie = setCookie.split(';')[0]!;

    const me = await call('/me', undefined, { cookie });
    assert.equal(me.status, 200);
    assert.equal(me.body.data.displayName, 'Asha');

    await call('/auth/logout', {}, { cookie });
    assert.equal((await call('/me', undefined, { cookie })).status, 401);
  });

  test('wrong password and unknown email give the same error', async () => {
    await call('/auth/register', adult());
    const wrong = await call('/auth/login', { email: 'owner@example.test', password: 'wrong-password' });
    const unknown = await call('/auth/login', { email: 'nobody@example.test', password: 'wrong-password' });
    assert.equal(wrong.status, 401);
    assert.deepEqual(wrong.body, unknown.body);
  });

  test('unauthenticated and forged cookies cannot read /me', async () => {
    assert.equal((await call('/me')).status, 401);
    assert.equal((await call('/me', undefined, { cookie: 'pet_session=forged' })).status, 401);
  });

  test('a damaged cookie reads as signed out and can still sign out', async () => {
    const cookie = 'pet_session=%';
    assert.equal((await call('/me', undefined, { cookie })).status, 401);
    assert.equal((await call('/auth/logout', {}, { cookie })).status, 204);
  });

  test('a password hashed with the earlier, cheaper cost still signs in', async () => {
    await call('/auth/register', adult());
    const salt = randomBytes(16);
    const key = scryptSync('correct-horse-1', salt, 64, { N: 16384, r: 8, p: 1 });
    const passwordHash = ['scrypt', 16384, 8, 1, salt.toString('base64'), key.toString('base64')].join('$');
    await prisma.user.updateMany({ data: { passwordHash } });
    assert.equal((await call('/auth/login', { email: 'owner@example.test', password: 'correct-horse-1' })).status, 200);
  });

  test('suspended account cannot sign in and loses existing sessions', async () => {
    await call('/auth/register', adult());
    const { cookie } = await call('/auth/login', { email: 'owner@example.test', password: 'correct-horse-1' });
    await prisma.user.updateMany({ data: { status: 'SUSPENDED' } });
    assert.equal((await call('/me', undefined, { cookie })).status, 401);
    const login = await call('/auth/login', { email: 'owner@example.test', password: 'correct-horse-1' });
    assert.equal(login.status, 403);
  });
});

describe('password reset', () => {
  test('forgot-password does not reveal registration; reset revokes sessions', async () => {
    await call('/auth/register', adult());
    const { cookie } = await call('/auth/login', { email: 'owner@example.test', password: 'correct-horse-1' });

    const known = await call('/auth/forgot-password', { email: 'owner@example.test' });
    const unknown = await call('/auth/forgot-password', { email: 'nobody@example.test' });
    assert.deepEqual(known.body, unknown.body);

    const token = await latestLinkToken('owner@example.test');
    assert.equal((await call('/auth/reset-password', { token, password: 'brand-new-pass-3' })).status, 200);
    assert.equal((await call('/me', undefined, { cookie })).status, 401);
    assert.equal((await call('/auth/login', { email: 'owner@example.test', password: 'brand-new-pass-3' })).status, 200);
    assert.equal((await call('/auth/reset-password', { token, password: 'again-again-4' })).status, 400);
  });

  async function twoResetTokens() {
    await call('/auth/register', adult());
    await call('/auth/forgot-password', { email: 'owner@example.test' });
    const older = await latestLinkToken('owner@example.test');
    await call('/auth/forgot-password', { email: 'owner@example.test' });
    return [older, await latestLinkToken('owner@example.test')] as const;
  }

  test('a reset retires every other reset link', async () => {
    const [older, newer] = await twoResetTokens();
    assert.equal((await call('/auth/reset-password', { token: newer, password: 'brand-new-pass-3' })).status, 200);
    assert.equal((await call('/auth/reset-password', { token: older, password: 'again-again-4' })).status, 400);
  });

  test('two links used at the same moment: only one reset succeeds', async () => {
    const tokens = await twoResetTokens();
    const results = await Promise.all(tokens.map((token, i) => call('/auth/reset-password', { token, password: `racing-pass-${i}` })));
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 400]);
  });

  test('reset verifies the email, so an expired verification link is not a dead end', async () => {
    await call('/auth/register', adult());
    await prisma.authToken.updateMany({ data: { expiresAt: new Date(0) } });
    await call('/auth/forgot-password', { email: 'owner@example.test' });
    const token = await latestLinkToken('owner@example.test');
    assert.equal((await call('/auth/reset-password', { token, password: 'brand-new-pass-3' })).status, 200);
    const user = await prisma.user.findFirstOrThrow();
    assert.equal(user.status, 'ACTIVE');
    assert.ok(user.emailVerifiedAt);
  });

  test('reset does not lift a suspension', async () => {
    await call('/auth/register', adult());
    await call('/auth/forgot-password', { email: 'owner@example.test' });
    const token = await latestLinkToken('owner@example.test');
    await prisma.user.updateMany({ data: { status: 'SUSPENDED' } });
    await call('/auth/reset-password', { token, password: 'brand-new-pass-3' });
    assert.equal((await prisma.user.findFirstOrThrow()).status, 'SUSPENDED');
  });
});

describe('request safety', () => {
  test('cross-site writes are refused', async () => {
    const res = await call('/auth/register', adult(), { origin: 'https://evil.example' });
    assert.equal(res.status, 403);
    assert.equal(await prisma.user.count(), 0);
  });

  test('login is rate-limited after 10 attempts a minute', async () => {
    const statuses = [];
    for (let i = 0; i < 11; i++) statuses.push((await call('/auth/login', { email: 'x@example.test', password: 'wrong' })).status);
    assert.deepEqual(statuses.slice(0, 10), Array(10).fill(401));
    assert.equal(statuses[10], 429);
  });

  test('changing the spelling of the address does not reset the limit', async () => {
    const spellings = ['/auth/login', '/auth/login/', '/AUTH/login', '/Auth/Login/'];
    const statuses = [];
    for (let i = 0; i < 11; i++) statuses.push((await call(spellings[i % 4]!, { email: 'x@example.test', password: 'wrong' })).status);
    assert.equal(statuses[10], 429);
  });

  test('unreadable request bodies are client errors, not server errors', async () => {
    const post = (contentType: string, body: string) =>
      fetch(`${base}/auth/login`, { method: 'POST', headers: { 'content-type': contentType }, body });
    const charset = await post('application/json; charset=latin9', '{}');
    assert.equal(charset.status, 415);
    assert.equal((await charset.json()).error.code, 'VALIDATION_ERROR');
    assert.equal((await post('application/json', JSON.stringify({ email: 'a'.repeat(200_000) }))).status, 413);
  });

  test('a busy port stops the server with an error instead of reporting success', async () => {
    // Held on the same address the server binds: macOS allows 127.0.0.1 beside a wildcard listener.
    const holder = createServer().listen(0, '127.0.0.1');
    await once(holder, 'listening');
    const child = spawn(process.execPath, ['--import', 'tsx', 'src/server.ts'], {
      env: { ...process.env, API_HOST: '127.0.0.1', API_PORT: String((holder.address() as AddressInfo).port) },
      timeout: 15_000,
    });
    let output = '';
    child.stdout.on('data', (chunk) => (output += chunk));
    child.stderr.on('data', (chunk) => (output += chunk));
    const [code] = await once(child, 'close');
    holder.close();
    assert.notEqual(code, 0);
    assert.match(output, /EADDRINUSE/);
    assert.doesNotMatch(output, /API listening/);
  });

  test('the dev outbox and a non-Secure cookie exist only when NODE_ENV is development', async () => {
    await call('/auth/register', adult());
    const original = process.env.NODE_ENV;
    try {
      for (const nodeEnv of [undefined, 'staging', 'production', 'development']) {
        if (nodeEnv === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = nodeEnv;
        await restartServer();
        const dev = nodeEnv === 'development';
        assert.equal((await call('/dev/outbox')).status, dev ? 200 : 404, `outbox with ${nodeEnv}`);
        const login = await fetch(`${base}/auth/login`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email: 'owner@example.test', password: 'correct-horse-1' }),
        });
        assert.equal(/;\s*Secure/i.test(login.headers.get('set-cookie') ?? ''), !dev, `Secure cookie with ${nodeEnv}`);
      }
    } finally {
      if (original === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = original;
    }
  });

  test('malformed JSON returns the standard error shape', async () => {
    const res = await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{' });
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error.code, 'VALIDATION_ERROR');
  });
});
