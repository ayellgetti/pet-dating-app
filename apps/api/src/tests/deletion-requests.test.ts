import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { AccountStatus, StaffRole } from '../generated/prisma/client';
import { prisma } from '../db';
import { adult, call, signedInOwner, useTestServer } from './helpers';

useTestServer();

async function staff(role: StaffRole) {
  const account = await signedInOwner(`${role.toLowerCase()}@example.test`);
  await prisma.roleAssignment.create({ data: { userId: account.id, role } });
  return account;
}
const list = (cookie?: string, query = '') => call(`/admin/deletion-requests${query}`, undefined, { cookie });
/** An account straight in the database. `daysAgo` is when it asked to be deleted, if it did. */
const account = (email: string, daysAgo: number | null, status: AccountStatus = 'DELETION_REQUESTED') =>
  prisma.user.create({
    data: {
      email,
      passwordHash: 'unused',
      dateOfBirth: new Date('1990-01-01'),
      adultConfirmedAt: new Date(),
      status,
      deletionRequestedAt: daysAgo === null ? null : new Date(Date.now() - daysAgo * 86_400_000),
    },
  });

describe('deletion requests', () => {
  test('an administrator sees who is waiting, longest first, and nothing more', async () => {
    const owner = await signedInOwner('asha@example.test');
    await call('/me/deletion-request', { password: adult().password }, { cookie: owner.cookie });
    const suspended = await account('suspended@example.test', 30, 'SUSPENDED');
    await account('older@example.test', 10);
    await account('gone@example.test', 40, 'DELETED');
    await account('staying@example.test', null, 'ACTIVE');

    const { status, body } = await list((await staff('ADMIN')).cookie);
    assert.equal(status, 200);
    assert.deepEqual(
      body.data.map((r: { email: string; status: string }) => [r.email, r.status]),
      [
        ['suspended@example.test', 'SUSPENDED'],
        ['older@example.test', 'DELETION_REQUESTED'],
        ['asha@example.test', 'DELETION_REQUESTED'],
      ],
    );
    assert.deepEqual(Object.keys(body.data[0]).sort(), ['email', 'id', 'requestedAt', 'status']);
    assert.equal(body.data[0].id, suspended.id);
    assert.equal(body.meta.nextCursor, null);
  });

  test('only administrators may look, and each look is recorded', async () => {
    await account('waiting@example.test', 1);
    const owner = await signedInOwner('owner@example.test');
    assert.equal((await list()).status, 401);
    for (const cookie of [owner.cookie, (await staff('MODERATOR')).cookie, (await staff('SUPPORT')).cookie]) {
      assert.equal((await list(cookie)).status, 403);
    }
    assert.equal(await prisma.auditLog.count({ where: { action: 'deletion_requests.view' } }), 0);

    const admin = await staff('ADMIN');
    await list(admin.cookie);
    const entry = await prisma.auditLog.findFirstOrThrow({ where: { action: 'deletion_requests.view' } });
    assert.deepEqual([entry.actorId, entry.metadata], [admin.id, { shown: 1 }]);
    assert.doesNotMatch(JSON.stringify(entry), /@example/);
  });

  test('a long list comes in pages', async () => {
    for (let i = 0; i < 55; i++) await account(`p${i}@example.test`, 100 - i);
    const admin = await staff('ADMIN');
    const first = await list(admin.cookie);
    const second = await list(admin.cookie, `?cursor=${first.body.meta.nextCursor}`);
    const emails = [...first.body.data, ...second.body.data].map((r: { email: string }) => r.email);
    assert.deepEqual(emails, Array.from({ length: 55 }, (_, i) => `p${i}@example.test`));
    assert.equal((await list(admin.cookie, '?cursor=nope')).status, 400);
  });
});
