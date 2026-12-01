import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { describe, test } from 'node:test';
import sharp from 'sharp';
import type { StaffRole } from '../generated/prisma/client';
import { prisma } from '../db';
import { adult, base, call, signedInOwner, useTestServer } from './helpers';

useTestServer();

async function staff(role: StaffRole, email = `${role.toLowerCase()}@example.test`) {
  const account = await signedInOwner(email);
  await prisma.roleAssignment.create({ data: { userId: account.id, role } });
  return account;
}
const get = (path: string, cookie?: string) => call(path, undefined, { cookie });
const move = (cookie: string, id: string, status: string, reason = 'checked') =>
  call(`/admin/reports/${id}/status`, { status, reason }, { cookie });
const actions = async () => (await prisma.auditLog.findMany({ orderBy: { createdAt: 'asc' } })).map((a) => a.action);

async function upload(cookie: string, path = '/me/avatar') {
  const image = await sharp({ create: { width: 10, height: 10, channels: 3, background: '#000' } }).jpeg().toBuffer();
  const res = await fetch(base + path, { method: 'POST', headers: { 'content-type': 'image/jpeg', cookie }, body: new Uint8Array(image) });
  assert.equal(res.status, 201);
  return (await res.json()).data.id as string;
}

describe('staff access', () => {
  test('only moderators and admins reach the queues; the role comes from the database', async () => {
    const owner = await signedInOwner();
    const support = await staff('SUPPORT');
    const moderator = await staff('MODERATOR');
    const admin = await staff('ADMIN');
    for (const path of ['/admin/reports', '/admin/media']) {
      assert.equal((await get(path)).status, 401);
      assert.equal((await get(path, owner.cookie)).status, 403);
      assert.equal((await get(path, support.cookie)).status, 403);
      assert.equal((await get(path, moderator.cookie)).status, 200);
      assert.equal((await get(path, admin.cookie)).status, 200);
    }
    const spoof = await fetch(`${base}/admin/reports?role=ADMIN`, { headers: { cookie: `${owner.cookie}; role=ADMIN`, 'x-role': 'ADMIN' } });
    assert.notEqual(spoof.status, 200);
    assert.equal((await get('/admin/audit-logs', moderator.cookie)).status, 403);
    assert.equal((await get('/admin/audit-logs', admin.cookie)).status, 200);
    assert.deepEqual((await get('/me', moderator.cookie)).body.data.roles, ['MODERATOR']);
    assert.deepEqual((await get('/me', owner.cookie)).body.data.roles, []);
  });

  test('a revoked role or an inactive account loses access at once', async () => {
    const moderator = await staff('MODERATOR');
    for (const status of ['RESTRICTED', 'PENDING_VERIFICATION', 'DELETION_REQUESTED'] as const) {
      await prisma.user.update({ where: { id: moderator.id }, data: { status } });
      assert.equal((await get('/admin/reports', moderator.cookie)).status, 403, status);
    }
    await prisma.user.update({ where: { id: moderator.id }, data: { status: 'ACTIVE' } });
    await prisma.roleAssignment.deleteMany();
    assert.equal((await get('/admin/reports', moderator.cookie)).status, 403);
  });

  test('the CRM origin may write; other origins may not', async () => {
    const body = { email: 'x@example.test', password: 'wrong' };
    assert.equal((await call('/auth/login', body, { origin: 'http://localhost:5174' })).status, 401);
    assert.equal((await call('/auth/login', body, { origin: 'http://localhost:5199' })).status, 403);
  });
});

describe('report queue', () => {
  async function reportAbout(targetOwnerId?: string, reporter = 'reporter@example.test') {
    const account = await signedInOwner(reporter);
    const res = await call('/reports', { category: 'HARASSMENT', targetOwnerId, details: 'private words' }, { cookie: account.cookie });
    return { reporter: account, id: res.body.data.id as string };
  }

  test('the list omits free text; opening a report shows it and is audited', async () => {
    const target = await signedInOwner('target@example.test');
    const { id } = await reportAbout(target.id);
    const moderator = await staff('MODERATOR');
    const list = await get('/admin/reports', moderator.cookie);
    assert.deepEqual(list.body.data.map((r: { id: string }) => r.id), [id]);
    assert.ok(!JSON.stringify(list.body).includes('private words'));
    const detail = await get(`/admin/reports/${id}`, moderator.cookie);
    assert.equal(detail.body.data.details, 'private words');
    assert.equal(detail.body.data.targetOwner.displayName, 'Asha');
    assert.ok(!JSON.stringify(detail.body).includes('scrypt'));
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: 'report.view' } });
    assert.deepEqual([log.actorId, log.targetId], [moderator.id, id]);
  });

  test('a case keeps the reported text as it was filed, whatever is edited afterwards', async () => {
    const target = await signedInOwner('target@example.test');
    const edit = (path: string, body: unknown) => call(path, body, { cookie: target.cookie, method: 'PATCH' });
    await edit('/me', { bio: 'abusive words' });
    const petId = (await call('/pets', { species: 'DOG', name: 'Rex', breed: 'Mix', bio: 'puppies for sale' }, { cookie: target.cookie })).body.data.id;
    const reporter = await signedInOwner('reporter@example.test');
    const file = async (body: unknown) => (await call('/reports', body, { cookie: reporter.cookie })).body.data;
    const aboutPet = await file({ category: 'UNLAWFUL_BREEDING_OR_TRAFFICKING', targetPetId: petId });
    const aboutOwner = await file({ category: 'HARASSMENT', targetOwnerId: target.id });
    const platform = await file({ category: 'OTHER' });
    assert.deepEqual(Object.keys(aboutPet).sort(), ['createdAt', 'id', 'status'], 'the reporter is not sent the copy');

    await edit('/me', { displayName: 'Kind', bio: 'hello' });
    await edit(`/pets/${petId}`, { name: 'Bud', bio: 'friendly dog' });
    await call(`/pets/${petId}`, undefined, { cookie: target.cookie, method: 'DELETE' });
    const moderator = await staff('MODERATOR');
    const saved = async (id: string) => (await get(`/admin/reports/${id}`, moderator.cookie)).body.data.snapshot;
    const owner = { displayName: 'Asha', bio: 'abusive words' };
    assert.deepEqual(await saved(aboutPet.id), { owner, pet: { name: 'Rex', breed: 'Mix', bio: 'puppies for sale' } });
    assert.deepEqual(await saved(aboutOwner.id), { owner });
    assert.equal(await saved(platform.id), null);
    assert.doesNotMatch(JSON.stringify((await get('/admin/reports', moderator.cookie)).body), /abusive|puppies/, 'the list stays free of text');
  });

  test('status follows the lifecycle, and every change is recorded', async () => {
    const { id } = await reportAbout();
    const moderator = await staff('MODERATOR');
    assert.equal((await move(moderator.cookie, id, 'CLOSED')).status, 409);
    assert.equal((await move(moderator.cookie, id, 'TRIAGED', '  ')).status, 400);
    for (const status of ['TRIAGED', 'UNDER_REVIEW', 'NO_VIOLATION', 'CLOSED']) {
      assert.equal((await move(moderator.cookie, id, status)).status, 200, status);
    }
    assert.equal((await move(moderator.cookie, id, 'TRIAGED')).status, 409);
    const detail = await get(`/admin/reports/${id}`, moderator.cookie);
    assert.deepEqual(
      detail.body.data.actions.map((a: { toStatus: string; actorId: string }) => [a.toStatus, a.actorId === moderator.id]),
      [['TRIAGED', true], ['UNDER_REVIEW', true], ['NO_VIOLATION', true], ['CLOSED', true]],
    );
    assert.equal((await actions()).filter((a) => a === 'report.status').length, 4);
    assert.deepEqual((await get('/admin/reports', moderator.cookie)).body.data, [], 'closed cases leave the default queue');
    assert.equal((await get('/admin/reports?status=CLOSED', moderator.cookie)).body.data.length, 1);
  });

  test('two staff moving a case at once: only one change is recorded', async () => {
    const { id } = await reportAbout();
    const a = await staff('MODERATOR');
    const b = await staff('ADMIN');
    const results = await Promise.all([move(a.cookie, id, 'TRIAGED'), move(b.cookie, id, 'TRIAGED')]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
    assert.equal(await prisma.reportAction.count(), 1);
  });

  test('staff cannot see or handle a report they filed or are named in', async () => {
    const accused = await staff('MODERATOR', 'accused@example.test');
    const { reporter, id } = await reportAbout(accused.id);
    await prisma.roleAssignment.create({ data: { userId: reporter.id, role: 'MODERATOR' } });
    for (const cookie of [accused.cookie, reporter.cookie]) {
      assert.deepEqual((await get('/admin/reports', cookie)).body.data, []);
      assert.equal((await get(`/admin/reports/${id}`, cookie)).status, 404);
      assert.equal((await move(cookie, id, 'TRIAGED')).status, 404);
    }
    assert.equal(await prisma.reportAction.count(), 0);
  });

  test('the queue is paged oldest first, and a page cursor survives the row changing status', async () => {
    const reporter = await signedInOwner('reporter@example.test');
    const start = Date.now() - 100_000;
    await prisma.report.createMany({
      data: Array.from({ length: 55 }, (_, i) => ({ reporterId: reporter.id, category: 'OTHER' as const, createdAt: new Date(start + i) })),
    });
    const moderator = await staff('MODERATOR');
    const first = await get('/admin/reports', moderator.cookie);
    assert.equal(first.body.data.length, 50);
    const cursor = first.body.meta.nextCursor as string;
    await prisma.report.update({ where: { id: cursor }, data: { status: 'CLOSED' } });
    const second = await get(`/admin/reports?cursor=${cursor}`, moderator.cookie);
    assert.equal(second.body.data.length, 5);
    assert.equal(second.body.meta.nextCursor, null);
    const ids = new Set([...first.body.data, ...second.body.data].map((r: { id: string }) => r.id));
    assert.equal(ids.size, 55);
    assert.equal((await get('/admin/reports?cursor=nope', moderator.cookie)).status, 400);
  });
});

describe('media review', () => {
  const decide = (cookie: string, id: string, decision: string, reason?: string) =>
    call(`/admin/media/${id}/decision`, { decision, reason }, { cookie });

  test('a moderator views and approves a waiting avatar, and can later take it down', async () => {
    const owner = await signedInOwner('asha@example.test');
    const viewer = await signedInOwner('ravi@example.test');
    await call('/me', { profileVisible: true }, { cookie: owner.cookie, method: 'PATCH' });
    const id = await upload(owner.cookie);
    const moderator = await staff('MODERATOR');
    const publicAvatar = async () => (await get(`/owners/${owner.id}/public`, viewer.cookie)).body.data.avatarId;

    const queue = (await get('/admin/media', moderator.cookie)).body.data;
    assert.deepEqual([queue[0].id, queue[0].ownerId, queue[0].kind], [id, owner.id, 'AVATAR']);
    assert.equal((await fetch(`${base}/admin/media/${id}/file`, { headers: { cookie: viewer.cookie } })).status, 403);
    assert.equal((await fetch(`${base}/admin/media/${id}/file`, { headers: { cookie: moderator.cookie } })).status, 200);
    assert.equal(await publicAvatar(), undefined);

    assert.equal((await decide(moderator.cookie, id, 'APPROVED')).status, 200);
    assert.equal(await publicAvatar(), id);
    assert.deepEqual((await get('/admin/media', moderator.cookie)).body.data, []);
    assert.equal((await decide(moderator.cookie, id, 'APPROVED')).status, 409);

    assert.equal((await decide(moderator.cookie, id, 'REJECTED')).status, 400, 'a rejection needs a reason');
    assert.equal((await decide(moderator.cookie, id, 'REJECTED', 'not a person or pet')).status, 200);
    assert.equal(await publicAvatar(), undefined);
    assert.equal((await decide(moderator.cookie, id, 'APPROVED')).status, 409, 'rejection is final');
    assert.deepEqual(
      (await actions()).filter((a) => a.startsWith('media.')),
      ['media.view', 'media.approved', 'media.rejected'],
    );
  });

  test('owners and support cannot decide, and staff cannot review their own upload', async () => {
    const moderator = await staff('MODERATOR');
    const support = await staff('SUPPORT');
    const mine = await upload(moderator.cookie);
    assert.equal((await decide(moderator.cookie, mine, 'APPROVED')).status, 404);
    assert.deepEqual((await get('/admin/media', moderator.cookie)).body.data, []);
    assert.equal((await decide(support.cookie, mine, 'APPROVED')).status, 403);
    const owner = await signedInOwner();
    assert.equal((await decide(owner.cookie, mine, 'APPROVED')).status, 403);
    assert.equal((await prisma.media.findUniqueOrThrow({ where: { id: mine } })).moderationStatus, 'PENDING');
  });

  test('photos of deleted pets leave the queue', async () => {
    const owner = await signedInOwner();
    const petId = (await call('/pets', { species: 'DOG', name: 'Rex' }, { cookie: owner.cookie })).body.data.id;
    const id = await upload(owner.cookie, `/pets/${petId}/media`);
    const moderator = await staff('MODERATOR');
    assert.equal((await get('/admin/media', moderator.cookie)).body.data.length, 1);
    await call(`/pets/${petId}`, undefined, { cookie: owner.cookie, method: 'DELETE' });
    assert.deepEqual((await get('/admin/media', moderator.cookie)).body.data, []);
    assert.equal((await decide(moderator.cookie, id, 'APPROVED')).status, 404);
  });
});

describe('audit and roles', () => {
  test('verification and deletion requests are audited without personal details', async () => {
    const owner = await signedInOwner();
    await call('/me/deletion-request', { password: adult().password }, { cookie: owner.cookie });
    await call('/me/deletion-request', { password: adult().password }, { cookie: owner.cookie });
    const logs = await prisma.auditLog.findMany({ orderBy: { createdAt: 'asc' } });
    assert.deepEqual(logs.map((l) => [l.action, l.targetId]), [
      ['account.activated', owner.id],
      ['account.deletion_requested', owner.id],
    ]);
    assert.ok(!JSON.stringify(logs).includes('@'));
  });

  test('the audit log pages newest first without repeating or dropping entries', async () => {
    const admin = await staff('ADMIN');
    await prisma.auditLog.deleteMany();
    const start = Date.now() - 100_000;
    await prisma.auditLog.createMany({
      data: Array.from({ length: 120 }, (_, i) => ({ action: `a${i}`, targetType: 'user', targetId: admin.id, createdAt: new Date(start + i) })),
    });
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const page: Awaited<ReturnType<typeof get>> = await get(`/admin/audit-logs${cursor ? `?cursor=${cursor}` : ''}`, admin.cookie);
      seen.push(...page.body.data.map((a: { action: string }) => a.action));
      cursor = page.body.meta.nextCursor;
    } while (cursor);
    assert.deepEqual(seen, Array.from({ length: 120 }, (_, i) => `a${119 - i}`));
  });

  async function roleCommand(...args: string[]) {
    const child = spawn(process.execPath, ['--import', 'tsx', 'src/scripts/role.ts', ...args], { timeout: 20_000 });
    const [code] = await once(child, 'close');
    return code;
  }

  test('the server command grants and revokes roles, and audits both', async () => {
    const owner = await signedInOwner('staff@example.test');
    await signedInOwner('pending@example.test', { verify: false });
    assert.equal(await roleCommand('grant', 'Staff@Example.test', 'MODERATOR'), 0);
    assert.equal((await get('/admin/reports', owner.cookie)).status, 200);
    assert.equal(await roleCommand('revoke', 'staff@example.test', 'MODERATOR'), 0);
    assert.equal((await get('/admin/reports', owner.cookie)).status, 403);
    for (const args of [
      ['grant', 'nobody@example.test', 'ADMIN'],
      ['grant', 'pending@example.test', 'ADMIN'],
      ['grant', 'staff@example.test', 'OWNER'],
      ['promote', 'staff@example.test', 'ADMIN'],
    ]) {
      assert.notEqual(await roleCommand(...args), 0, args.join(' '));
    }
    assert.equal(await prisma.roleAssignment.count(), 0);
    assert.deepEqual((await actions()).filter((a) => a.startsWith('role.')), ['role.grant', 'role.revoke']);
  });
});
