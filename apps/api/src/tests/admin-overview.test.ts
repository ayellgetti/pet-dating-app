import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { prisma } from '../db';
import { call, signedInOwner, useTestServer } from './helpers';

useTestServer();

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);

async function staff(role: 'ADMIN' | 'MODERATOR') {
  const owner = await signedInOwner(`${role.toLowerCase()}@example.test`);
  await prisma.roleAssignment.create({ data: { userId: owner.id, role } });
  return owner;
}

/** An owner with one dog, created some days ago, written straight to the database to control the dates. */
async function ownerWithPet(n: number, days: number, extra: { deletedPet?: boolean; localityId?: string } = {}) {
  const user = await prisma.user.create({
    data: {
      email: `o${n}@example.test`,
      passwordHash: 'x',
      dateOfBirth: new Date('1990-01-01'),
      adultConfirmedAt: new Date(),
      createdAt: daysAgo(days),
      profile: { create: { displayName: `O${n}`, localityId: extra.localityId } },
    },
  });
  const pet = await prisma.pet.create({
    data: { ownerId: user.id, name: `P${n}`, species: 'DOG', createdAt: daysAgo(days), deletedAt: extra.deletedPet ? new Date() : null },
  });
  return { user, pet };
}

describe('admin overview', () => {
  test('is for administrators', async () => {
    assert.equal((await call('/admin/overview')).status, 401);
    const moderator = await staff('MODERATOR');
    assert.equal((await call('/admin/overview', undefined, { cookie: moderator.cookie })).status, 403);
  });

  test('counts the last seven days against the seven before, with a zero-filled series', async () => {
    const admin = await staff('ADMIN');
    const place = await prisma.locality.create({
      data: { countryCode: 'IN', region: 'Maharashtra', city: 'Pune', name: 'Baner', latitude: 18.5, longitude: 73.8, source: 'test' },
    });
    const a = await ownerWithPet(1, 1, { localityId: place.id });
    const b = await ownerWithPet(2, 2, { localityId: place.id });
    await ownerWithPet(3, 10, { deletedPet: true });
    await ownerWithPet(4, 400);
    const [first, second] = a.pet.id < b.pet.id ? [a, b] : [b, a];
    const match = await prisma.match.create({
      data: { petAId: first.pet.id, petBId: second.pet.id, ownerAId: first.user.id, ownerBId: second.user.id, intent: 'SOCIAL', createdAt: daysAgo(1) },
    });
    await prisma.message.create({ data: { matchId: match.id, senderOwnerId: a.user.id, body: 'private words', createdAt: daysAgo(9) } });

    const res = await call('/admin/overview', undefined, { cookie: admin.cookie });
    assert.equal(res.status, 200);
    const { totals, series, species, cities } = res.body.data;
    // The administrator's own account was made just now.
    assert.deepEqual(totals.owners, { total: 5, last7: 3, previous7: 1 });
    assert.deepEqual(totals.pets, { total: 3, last7: 2, previous7: 0 });
    assert.deepEqual(totals.matches, { total: 1, last7: 1, previous7: 0 });
    assert.deepEqual(totals.messages, { total: 1, last7: 0, previous7: 1 });
    assert.equal(series.length, 30);
    assert.equal(series.at(-1).start, new Date().toISOString().slice(0, 10));
    const sum = (key: string) => series.reduce((n: number, point: Record<string, number>) => n + point[key]!, 0);
    assert.deepEqual([sum('owners'), sum('matches')], [4, 1]);
    assert.deepEqual(species, [{ species: 'DOG', count: 3 }]);
    assert.deepEqual(cities, [{ city: 'Pune', count: 2 }]);
    // Numbers only: no addresses, names or messages.
    assert.doesNotMatch(JSON.stringify(res.body), /@|private words|"O1"/);
  });

  test('groups by week or month, and refuses anything else', async () => {
    const admin = await staff('ADMIN');
    const get = (query: string) => call(`/admin/overview${query}`, undefined, { cookie: admin.cookie });
    const weekly = (await get('?period=weekly')).body.data.series;
    assert.equal(weekly.length, 12);
    assert.equal(new Date(weekly.at(-1).start).getUTCDay(), 1, 'weeks start on Monday');
    assert.equal(weekly.at(-1).owners, 1);
    const monthly = (await get('?period=monthly')).body.data.series;
    assert.equal(monthly.length, 12);
    assert.ok(monthly.every((point: { start: string }) => point.start.endsWith('-01')));
    assert.equal(new Set(monthly.map((point: { start: string }) => point.start)).size, 12);
    assert.equal((await get('?period=hourly')).status, 400);
  });

  test('says what waits for this member of staff, as the queues do', async () => {
    const admin = await staff('ADMIN');
    const a = await ownerWithPet(1, 1);
    const report = { category: 'OTHER' as const, reporterId: a.user.id };
    await prisma.report.createMany({
      data: [report, { ...report, status: 'CLOSED' as const }, { ...report, targetOwnerId: admin.id }, { ...report, reporterId: admin.id }],
    });
    const photo = { kind: 'PET_PHOTO' as const, ownerId: a.user.id, petId: a.pet.id, width: 1, height: 1, sizeBytes: 1 };
    await prisma.media.createMany({
      data: [
        { id: '11111111-1111-4111-8111-111111111111', ...photo },
        { id: '22222222-2222-4222-8222-222222222222', ...photo, moderationStatus: 'APPROVED' },
      ],
    });
    await prisma.user.update({ where: { id: a.user.id }, data: { deletionRequestedAt: new Date(), status: 'DELETION_REQUESTED' } });
    const res = await call('/admin/overview', undefined, { cookie: admin.cookie });
    assert.deepEqual(res.body.data.waiting, { reports: 1, photos: 1, deletionRequests: 1 });
  });
});
