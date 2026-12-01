import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, test } from 'node:test';
import { prisma } from '../db';
import { adult, call, useTestServer } from './helpers';

useTestServer();

const original = process.env.NODE_ENV;
// null leaves NODE_ENV unset.
const set = (flag: string, nodeEnv: string | null = 'development') => {
  process.env.AUTO_VERIFY_EMAIL = flag;
  if (nodeEnv === null) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = nodeEnv;
};
afterEach(() => {
  process.env.AUTO_VERIFY_EMAIL = '';
  if (original === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = original;
});

const email = 'new@example.test';
const register = (extra: Record<string, unknown> = {}) => call('/auth/register', { ...adult(email), ...extra });

describe('AUTO_VERIFY_EMAIL', () => {
  test('when true, a new account is verified at once and no link is sent', async () => {
    set('true');
    const res = await register();
    assert.equal(res.status, 202);
    assert.equal(res.body.data.verified, true);
    assert.equal(await prisma.emailOutbox.count(), 0);
    assert.equal(await prisma.authToken.count(), 0);
    const login = await call('/auth/login', { email, password: adult().password });
    assert.deepEqual([login.body.data.status, login.body.data.emailVerified], ['ACTIVE', true]);
    const entry = await prisma.auditLog.findFirstOrThrow({ where: { action: 'account.activated' } });
    assert.deepEqual(entry.metadata, { auto: true });
  });

  test('when true, signing up again looks the same and changes nothing', async () => {
    set('true');
    const first = await register();
    const again = await register({ password: 'another-password-1' });
    assert.deepEqual(again.body, first.body);
    assert.equal(await prisma.user.count(), 1);
    assert.equal((await call('/auth/login', { email, password: 'another-password-1' })).status, 401);
  });

  test('anything but true keeps verification by email', async () => {
    for (const flag of ['', 'false', '1', 'TRUE']) {
      await prisma.$executeRawUnsafe('TRUNCATE users, email_outbox CASCADE');
      set(flag);
      const res = await register();
      assert.equal(res.body.data.verified, undefined, flag);
      assert.equal((await prisma.user.findFirstOrThrow()).status, 'PENDING_VERIFICATION', flag);
      assert.match((await prisma.emailOutbox.findFirstOrThrow()).body, /verify-email\?token=/);
    }
  });

  test('outside development it verifies nobody', async () => {
    for (const nodeEnv of ['production', null]) {
      set('true', nodeEnv);
      assert.equal((await register()).status, 500, String(nodeEnv));
      assert.equal(await prisma.user.count(), 0);
    }
  });

  test('outside development the server refuses to start with it', async () => {
    const root = fileURLToPath(new URL('../..', import.meta.url));
    const server = spawn(process.execPath, ['--import', 'tsx', 'src/server.ts'], {
      cwd: root,
      env: { ...process.env, AUTO_VERIFY_EMAIL: 'true', NODE_ENV: 'production', API_PORT: '0' },
    });
    let output = '';
    server.stderr.on('data', (chunk) => (output += chunk));
    server.stdout.on('data', (chunk) => (output += chunk));
    const timer = setTimeout(() => server.kill(), 15_000);
    const [code] = await once(server, 'exit');
    clearTimeout(timer);
    assert.notEqual(code, 0);
    assert.match(output, /AUTO_VERIFY_EMAIL=true works only with NODE_ENV=development/);
    assert.doesNotMatch(output, /API listening/);
  });
});
