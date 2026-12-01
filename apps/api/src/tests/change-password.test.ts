import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { prisma } from '../db';
import { adult, call, latestLinkToken, signedInOwner, useTestServer } from './helpers';

useTestServer();

const email = 'owner@example.test';
const oldPassword = adult().password;
const newPassword = 'a-brand-new-secret-2';
const signIn = (password: string) => call('/auth/login', { email, password });
const me = (cookie: string) => call('/me', undefined, { cookie });
const change = (cookie: string, body: object = { currentPassword: oldPassword, newPassword }) => call('/me/password', body, { cookie });

describe('changing your password', () => {
  test('needs a signed-in account', async () => {
    assert.equal((await call('/me/password', { currentPassword: oldPassword, newPassword })).status, 401);
  });

  test('refuses a wrong current password and changes nothing', async () => {
    const owner = await signedInOwner(email);
    const res = await change(owner.cookie, { currentPassword: 'not-the-password', newPassword });
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'INVALID_PASSWORD');
    assert.equal((await me(owner.cookie)).status, 200);
    assert.equal((await signIn(oldPassword)).status, 200);
  });

  test('refuses a short password, or the same one again, naming the field', async () => {
    const owner = await signedInOwner(email);
    for (const next of ['short', oldPassword]) {
      const res = await change(owner.cookie, { currentPassword: oldPassword, newPassword: next });
      assert.equal(res.status, 400, next);
      assert.equal(res.body.error.fields[0].path, 'newPassword');
    }
  });

  test('swaps the password, signs other devices out, and keeps this one signed in', async () => {
    const owner = await signedInOwner(email);
    const otherDevice = (await signIn(oldPassword)).cookie!;
    await call('/auth/forgot-password', { email });
    const resetToken = await latestLinkToken(email);

    const res = await change(owner.cookie);
    assert.equal(res.status, 200);
    // A fresh session replaces the one that asked.
    assert.ok(res.cookie && res.cookie !== owner.cookie);
    assert.equal((await me(res.cookie)).status, 200);
    assert.equal((await me(owner.cookie)).status, 401);
    assert.equal((await me(otherDevice)).status, 401);
    assert.equal((await signIn(oldPassword)).status, 401);
    assert.equal((await signIn(newPassword)).status, 200);
    // A reset link asked for earlier no longer works.
    assert.equal((await call('/auth/reset-password', { token: resetToken, password: 'someone-elses-choice' })).status, 400);

    const notice = await prisma.emailOutbox.findFirstOrThrow({ where: { toEmail: email, subject: 'Your password was changed' } });
    assert.ok(!notice.body.includes(newPassword) && !notice.body.includes(oldPassword));
    assert.equal(await prisma.auditLog.count({ where: { action: 'account.password_changed', actorId: owner.id } }), 1);
  });
});
