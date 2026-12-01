import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { prisma } from '../db';
import { call, signedInOwner, useTestServer } from './helpers';

useTestServer();

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000);

async function staff(role: 'ADMIN' | 'MODERATOR') {
  const owner = await signedInOwner(`${role.toLowerCase()}@example.test`);
  await prisma.roleAssignment.create({ data: { userId: owner.id, role } });
  return owner;
}

/** An owner who filed reports, uploaded a photo and asked to be deleted. */
async function waitingWork(staffId: string) {
  const user = await prisma.user.create({
    data: {
      email: 'someone@example.test',
      passwordHash: 'x',
      dateOfBirth: new Date('1990-01-01'),
      adultConfirmedAt: new Date(),
      status: 'DELETION_REQUESTED',
      deletionRequestedAt: hoursAgo(3),
      profile: { create: { displayName: 'Someone' } },
    },
  });
  const report = { category: 'HARASSMENT' as const, reporterId: user.id, details: 'private words' };
  await prisma.report.createMany({
    data: [
      { ...report, createdAt: hoursAgo(1) },
      { ...report, createdAt: hoursAgo(5), status: 'TRIAGED' as const },
      { ...report, createdAt: hoursAgo(1), targetOwnerId: staffId },
    ],
  });
  const photo = { ownerId: user.id, kind: 'AVATAR' as const, width: 1, height: 1, sizeBytes: 1 };
  await prisma.media.createMany({
    data: [
      { id: '11111111-1111-4111-8111-111111111111', ...photo, createdAt: hoursAgo(2) },
      { id: '22222222-2222-4222-8222-222222222222', ...photo, moderationStatus: 'APPROVED' },
    ],
  });
}

describe('staff notifications', () => {
  test('are for moderators and administrators', async () => {
    assert.equal((await call('/admin/notifications')).status, 401);
    const owner = await signedInOwner();
    assert.equal((await call('/admin/notifications', undefined, { cookie: owner.cookie })).status, 403);
  });

  test('list new reports, waiting photos and, for an administrator, deletion requests, newest first', async () => {
    const admin = await staff('ADMIN');
    await waitingWork(admin.id);
    const res = await call('/admin/notifications', undefined, { cookie: admin.cookie });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data.waiting, { reports: 1, photos: 1, deletionRequests: 1 });
    assert.deepEqual(
      res.body.data.items.map((item: { kind: string; detail: string | null }) => [item.kind, item.detail]),
      [['REPORT', 'HARASSMENT'], ['PHOTO', 'AVATAR'], ['DELETION_REQUEST', null]],
    );
    // No addresses, names or what a report says.
    assert.doesNotMatch(JSON.stringify(res.body), /@|Someone|private words/);
  });

  test('do not tell a moderator about deletion requests', async () => {
    const moderator = await staff('MODERATOR');
    await waitingWork(moderator.id);
    const { data } = (await call('/admin/notifications', undefined, { cookie: moderator.cookie })).body;
    assert.equal(data.waiting.deletionRequests, null);
    assert.deepEqual(data.items.map((item: { kind: string }) => item.kind), ['REPORT', 'PHOTO']);
  });

  test('show the newest five and count all of them', async () => {
    const moderator = await staff('MODERATOR');
    const reporter = await signedInOwner('reporter@example.test');
    await prisma.report.createMany({
      data: Array.from({ length: 7 }, (_, n) => ({ category: 'OTHER' as const, reporterId: reporter.id, createdAt: hoursAgo(n) })),
    });
    const { data } = (await call('/admin/notifications', undefined, { cookie: moderator.cookie })).body;
    assert.equal(data.items.length, 5);
    assert.equal(data.waiting.reports, 7);
    assert.ok(data.items[0].createdAt > data.items[4].createdAt);
  });
});
