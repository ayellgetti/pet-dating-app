import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { prisma } from '../db';
import { call, signedInOwner, useTestServer } from './helpers';

useTestServer();

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);
const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);

async function staff(role: 'ADMIN' | 'MODERATOR') {
  const owner = await signedInOwner(`${role.toLowerCase()}@example.test`);
  await prisma.roleAssignment.create({ data: { userId: owner.id, role } });
  return owner;
}
const overview = async (cookie: string, range = '') => (await call(`/admin/overview${range && `?range=${range}`}`, undefined, { cookie })).body.data;

/** An owner with one dog, created some days ago, written straight to the database to control the dates. */
async function ownerWithPet(n: number, days: number, extra: { deletedPet?: boolean; localityId?: string; verified?: boolean } = {}) {
  const user = await prisma.user.create({
    data: {
      email: `o${n}@example.test`,
      passwordHash: 'x',
      dateOfBirth: new Date('1990-01-01'),
      adultConfirmedAt: new Date(),
      emailVerifiedAt: extra.verified === false ? null : new Date(),
      createdAt: daysAgo(days),
      profile: { create: { displayName: `O${n}`, localityId: extra.localityId } },
    },
  });
  const pet = await prisma.pet.create({
    data: { ownerId: user.id, name: `P${n}`, species: 'DOG', status: 'ACTIVE', createdAt: daysAgo(days), deletedAt: extra.deletedPet ? new Date() : null },
  });
  return { user, pet };
}

describe('admin overview', () => {
  test('is for administrators', async () => {
    assert.equal((await call('/admin/overview')).status, 401);
    const moderator = await staff('MODERATOR');
    assert.equal((await call('/admin/overview', undefined, { cookie: moderator.cookie })).status, 403);
  });

  test('counts each measure in the range and in the same length before it, point by point', async () => {
    const admin = await staff('ADMIN');
    for (const [n, days] of [[1, 1], [2, 2], [3, 10], [4, 40], [5, 400]] as const) await ownerWithPet(n, days, { deletedPet: n === 3 });
    const point = (data: { metrics: { owners: { now: number[]; before: number[] } } }) => [sum(data.metrics.owners.now), sum(data.metrics.owners.before)];

    const week = await overview(admin.cookie, '7d');
    // The administrator's own account was made just now. Days 7 to 13 hold only the owner of 10 days ago.
    assert.deepEqual(point(week), [3, 1]);
    assert.equal(week.metrics.owners.total, 6);
    assert.deepEqual([week.starts.length, week.metrics.owners.now.length, week.metrics.owners.before.length, week.step], [7, 7, 7, 1]);
    assert.equal(week.starts.at(-1), new Date().toISOString().slice(0, 10));
    assert.equal(week.metrics.owners.now.at(-1), 1, 'the account made today is in the last point');

    assert.deepEqual(point(await overview(admin.cookie, '30d')), [4, 1]);
    assert.deepEqual(point(await overview(admin.cookie)), [4, 1], '30 days unless asked');

    const year = await overview(admin.cookie, '52w');
    assert.deepEqual([year.starts.length, year.step], [52, 7]);
    assert.equal(new Date(year.starts[1]).getTime() - new Date(year.starts[0]).getTime(), 7 * 86_400_000);
    assert.deepEqual(point(year), [5, 1]);
    // A pet that was deleted is not counted.
    assert.equal(year.metrics.pets.total, 4);
    assert.equal((await call('/admin/overview?range=3d', undefined, { cookie: admin.cookie })).status, 400);
  });

  test('counts matches and messages', async () => {
    const admin = await staff('ADMIN');
    const a = await ownerWithPet(1, 3);
    const b = await ownerWithPet(2, 3);
    const [first, second] = a.pet.id < b.pet.id ? [a, b] : [b, a];
    const match = await prisma.match.create({
      data: { petAId: first.pet.id, petBId: second.pet.id, ownerAId: first.user.id, ownerBId: second.user.id, intent: 'SOCIAL', createdAt: daysAgo(1) },
    });
    await prisma.message.createMany({
      data: [1, 1, 9].map((days) => ({ matchId: match.id, senderOwnerId: a.user.id, body: 'private words', createdAt: daysAgo(days) })),
    });
    const data = await overview(admin.cookie, '7d');
    assert.deepEqual([data.metrics.matches.total, sum(data.metrics.matches.now), sum(data.metrics.matches.before)], [1, 1, 0]);
    assert.deepEqual([data.metrics.messages.total, sum(data.metrics.messages.now), sum(data.metrics.messages.before)], [3, 2, 1]);
    assert.doesNotMatch(JSON.stringify(data), /@|private words|"O1"/);
  });

  test('shows how far owners get, each step counting only those who reached the one before', async () => {
    const admin = await staff('ADMIN');
    const place = await prisma.locality.create({
      data: { countryCode: 'IN', region: 'Maharashtra', city: 'Pune', name: 'Baner', latitude: 18.5, longitude: 73.8, source: 'test' },
    });
    await ownerWithPet(1, 1, { verified: false });
    const placed = await ownerWithPet(2, 1, { localityId: place.id });
    const social = await ownerWithPet(3, 1, { localityId: place.id });
    await prisma.petIntent.create({ data: { petId: social.pet.id, intent: 'SOCIAL', discoveryEnabled: true, ownerConsentAt: new Date() } });
    const [first, second] = placed.pet.id < social.pet.id ? [placed, social] : [social, placed];
    const match = await prisma.match.create({
      data: { petAId: first.pet.id, petBId: second.pet.id, ownerAId: first.user.id, ownerBId: second.user.id, intent: 'SOCIAL' },
    });
    await prisma.message.create({ data: { matchId: match.id, senderOwnerId: social.user.id, body: 'hello' } });
    const { funnel, cities } = await overview(admin.cookie);
    // Staff are not counted as owners. Only the third owner offered a pet, so only they can have matched and chatted.
    assert.deepEqual(funnel.map((step: { count: number }) => step.count), [3, 2, 2, 2, 1, 1, 1]);
    assert.equal(funnel[0].label, 'Signed up');
    assert.deepEqual(cities, [{ city: 'Pune', count: 2 }]);
  });

  test('reports what staff did and what people reported in the range', async () => {
    const admin = await staff('ADMIN');
    const a = await ownerWithPet(1, 1);
    const report = { reporterId: a.user.id };
    await prisma.report.createMany({
      data: [
        { ...report, category: 'HARASSMENT', createdAt: daysAgo(1) },
        { ...report, category: 'HARASSMENT', createdAt: daysAgo(2) },
        { ...report, category: 'SCAM_OR_IMPERSONATION', createdAt: daysAgo(9) },
        { ...report, category: 'HARASSMENT', createdAt: daysAgo(100) },
      ],
    });
    const closed = await prisma.report.create({ data: { ...report, category: 'OTHER', status: 'CLOSED', createdAt: daysAgo(3) } });
    await prisma.reportAction.createMany({
      data: [
        { reportId: closed.id, actorId: admin.id, fromStatus: 'ACTIONED', toStatus: 'CLOSED', reason: 'done', createdAt: daysAgo(1) },
        { reportId: closed.id, actorId: admin.id, fromStatus: 'NEW', toStatus: 'TRIAGED', reason: 'seen', createdAt: daysAgo(2) },
        { reportId: closed.id, actorId: admin.id, fromStatus: 'ACTIONED', toStatus: 'CLOSED', reason: 'older', createdAt: daysAgo(50) },
      ],
    });
    const decide = (action: string, days: number) => ({ actorId: admin.id, action, targetType: 'media', targetId: admin.id, createdAt: daysAgo(days) });
    await prisma.auditLog.createMany({
      data: [decide('media.approved', 1), decide('media.approved', 2), decide('media.rejected', 1), decide('media.approved', 20), decide('media.view', 1)],
    });
    const { safety } = await overview(admin.cookie, '7d');
    // Three were filed in the range, one of them already closed, and one in the week before.
    assert.deepEqual(safety.reports, { now: 3, before: 1 });
    assert.equal(safety.casesClosed, 1);
    assert.deepEqual([safety.photosApproved, safety.photosRejected], [2, 1]);
    assert.deepEqual(safety.categories, [{ category: 'HARASSMENT', count: 2 }, { category: 'OTHER', count: 1 }]);
  });

  test('says what waits for this member of staff, and for how long, as the queues do', async () => {
    const admin = await staff('ADMIN');
    const a = await ownerWithPet(1, 1);
    const report = { category: 'OTHER' as const, reporterId: a.user.id };
    await prisma.report.createMany({
      data: [
        { ...report, createdAt: daysAgo(2) },
        { ...report, createdAt: daysAgo(5), status: 'TRIAGED' as const },
        { ...report, status: 'CLOSED' as const },
        { ...report, targetOwnerId: admin.id, createdAt: daysAgo(30) },
        { ...report, reporterId: admin.id, createdAt: daysAgo(30) },
      ],
    });
    const photo = { kind: 'PET_PHOTO' as const, ownerId: a.user.id, petId: a.pet.id, width: 1, height: 1, sizeBytes: 1 };
    await prisma.media.createMany({
      data: [
        { id: '11111111-1111-4111-8111-111111111111', ...photo, createdAt: daysAgo(4) },
        { id: '22222222-2222-4222-8222-222222222222', ...photo, moderationStatus: 'APPROVED', createdAt: daysAgo(40) },
      ],
    });
    await prisma.user.update({ where: { id: a.user.id }, data: { deletionRequestedAt: new Date(), status: 'DELETION_REQUESTED' } });
    const { waiting } = await overview(admin.cookie);
    assert.deepEqual([waiting.reports, waiting.photos, waiting.deletionRequests], [2, 1, 1]);
    const age = (iso: string) => Math.round((Date.now() - new Date(iso).getTime()) / 86_400_000);
    assert.equal(age(waiting.oldestNewReport), 2);
    assert.equal(age(waiting.oldestPhoto), 4);
  });

  test('has no oldest dates when nothing waits', async () => {
    const admin = await staff('ADMIN');
    const { waiting } = await overview(admin.cookie);
    assert.deepEqual(waiting, { reports: 0, photos: 0, deletionRequests: 0, oldestNewReport: null, oldestPhoto: null });
  });
});
