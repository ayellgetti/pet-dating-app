import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { StaffRole } from '../generated/prisma/client';
import { prisma } from '../db';
import { matched } from './discovery-helpers';
import { adult, call, signedInOwner, useTestServer } from './helpers';

useTestServer();

async function staff(role: StaffRole, email = `${role.toLowerCase()}@example.test`) {
  const account = await signedInOwner(email);
  await prisma.roleAssignment.create({ data: { userId: account.id, role } });
  return account;
}
const file = async (cookie: string, body: Record<string, unknown>) =>
  (await call('/reports', { category: 'UNSAFE_MEETUP', ...body }, { cookie })).body.data.id as string;
const decide = (cookie: string | undefined, reportId: string, suspended: boolean, reason = 'repeated threats') =>
  call(`/admin/reports/${reportId}/suspension`, { suspended, reason }, { cookie });
const me = (cookie: string) => call('/me', undefined, { cookie });
const login = (email: string) => call('/auth/login', { email, password: adult().password });
const statusOf = async (id: string) => (await prisma.user.findUniqueOrThrow({ where: { id } })).status;

async function reported({ verify = true } = {}) {
  const target = await signedInOwner('target@example.test', { verify });
  const reporter = await signedInOwner('reporter@example.test');
  const id = await file(reporter.cookie, { targetOwnerId: target.id });
  return { target, reporter, id, moderator: await staff('MODERATOR') };
}

describe('suspending from a case', () => {
  test('signs the owner out, refuses sign-in, and is written down', async () => {
    const { target, id, moderator } = await reported();
    const result = await decide(moderator.cookie, id, true);
    assert.equal(result.status, 200);
    assert.deepEqual(result.body.data, { id: target.id, status: 'SUSPENDED' });
    assert.equal((await me(target.cookie)).status, 401);
    assert.equal((await login('target@example.test')).body.error.code, 'ACCOUNT_UNAVAILABLE');

    const action = await prisma.reportAction.findFirstOrThrow();
    assert.deepEqual(
      [action.accountAction, action.actorId, action.fromStatus, action.toStatus, action.reason],
      ['SUSPENDED', moderator.id, 'NEW', 'NEW', 'repeated threats'],
    );
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: 'account.suspended' } });
    assert.deepEqual([log.actorId, log.targetId, log.metadata], [moderator.id, target.id, { reportId: id }]);
  });

  test('restoring allows a new sign-in but revives nothing', async () => {
    const { target, id, moderator } = await reported();
    await decide(moderator.cookie, id, true);
    const result = await decide(moderator.cookie, id, false, 'appeal upheld');
    assert.deepEqual(result.body.data, { id: target.id, status: 'ACTIVE' });
    assert.equal((await me(target.cookie)).status, 401, 'the old sign-in stays ended');
    assert.equal((await login('target@example.test')).status, 200);
    assert.equal(await prisma.auditLog.count({ where: { action: 'account.restored' } }), 1);
  });

  test('restoring returns an unverified or leaving account to where it was', async () => {
    const { target, id, moderator } = await reported({ verify: false });
    await decide(moderator.cookie, id, true);
    assert.equal((await decide(moderator.cookie, id, false)).body.data.status, 'PENDING_VERIFICATION');

    await prisma.user.update({ where: { id: target.id }, data: { status: 'DELETION_REQUESTED', deletionRequestedAt: new Date() } });
    await decide(moderator.cookie, id, true);
    assert.equal((await decide(moderator.cookie, id, false)).body.data.status, 'DELETION_REQUESTED');
  });

  test('calls off meetups at once and hides the match until restored', async () => {
    const { asha, ravi, ids, matchId } = await matched();
    const startsAt = new Date(Date.now() + 3 * 86_400_000).toISOString();
    const terms = { startsAt, localityId: ids.km3, placeType: 'PUBLIC_PARK', acknowledgeSafety: true };
    assert.equal((await call(`/matches/${matchId}/meetups`, terms, { cookie: ravi.cookie })).status, 201);
    const id = await file(asha.cookie, { targetPetId: ravi.petId });
    // Reporting alone already cancels for the reporter; put the plan back to see what suspension does.
    await prisma.meetup.updateMany({ data: { status: 'CONFIRMED' } });
    const moderator = await staff('MODERATOR');
    assert.equal((await decide(moderator.cookie, id, true)).status, 200);
    assert.equal(await statusOf(ravi.id), 'SUSPENDED', 'a pet report acts on its owner');
    assert.equal((await prisma.meetup.findFirstOrThrow()).status, 'CANCELLED');
    await decide(moderator.cookie, id, false);
    assert.equal((await prisma.meetup.findFirstOrThrow()).status, 'CANCELLED', 'restoring brings no meeting back');
  });

  test('needs a reason, a moderator, and a case the moderator may handle', async () => {
    const { target, reporter, id, moderator } = await reported();
    const support = await staff('SUPPORT');
    assert.equal((await decide(undefined, id, true)).status, 401);
    assert.equal((await decide(reporter.cookie, id, true)).status, 403);
    assert.equal((await decide(support.cookie, id, true)).status, 403);
    assert.equal((await decide(moderator.cookie, id, true, '  ')).status, 400);
    const aboutThem = await file(reporter.cookie, { targetOwnerId: moderator.id });
    assert.equal((await decide(moderator.cookie, aboutThem, true)).status, 404);
    assert.equal(await statusOf(target.id), 'ACTIVE');
    assert.equal(await prisma.reportAction.count(), 0);
  });

  test('only an administrator can suspend or restore staff', async () => {
    const reporter = await signedInOwner('reporter@example.test');
    const accused = await staff('ADMIN', 'accused@example.test');
    const id = await file(reporter.cookie, { targetOwnerId: accused.id });
    const moderator = await staff('MODERATOR');
    const admin = await staff('ADMIN');
    assert.equal((await decide(moderator.cookie, id, true)).status, 403);
    assert.equal((await decide(admin.cookie, id, true)).status, 200);
    assert.equal((await decide(moderator.cookie, id, false)).status, 403);
    assert.equal(await statusOf(accused.id), 'SUSPENDED');
  });

  test('refuses what makes no sense, and records one of two simultaneous suspensions', async () => {
    const { reporter, id, moderator } = await reported();
    assert.equal((await decide(moderator.cookie, id, false)).status, 409, 'nothing to restore');
    const platform = await file(reporter.cookie, {});
    assert.equal((await decide(moderator.cookie, platform, true)).status, 409, 'no owner to suspend');
    for (const status of ['NO_VIOLATION', 'CLOSED'] as const) {
      await prisma.report.update({ where: { id }, data: { status } });
      assert.equal((await decide(moderator.cookie, id, true)).status, 409, status);
    }
    await prisma.report.update({ where: { id }, data: { status: 'UNDER_REVIEW' } });
    const admin = await staff('ADMIN');
    const results = await Promise.all([decide(moderator.cookie, id, true), decide(admin.cookie, id, true)]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
    assert.equal(await prisma.reportAction.count(), 1);
    await prisma.report.update({ where: { id }, data: { status: 'CLOSED' } });
    assert.equal((await decide(moderator.cookie, id, false)).status, 200, 'an appeal can be honoured after closing');
  });
});
