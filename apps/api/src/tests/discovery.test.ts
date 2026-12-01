import { DISCOVERY_NOTICE, DISTANCE_BANDS } from '@pet/types';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { describe, test } from 'node:test';
import { bandFor } from '../features/discovery/distance';
import { saveFile } from '../features/media/storage';
import type { Prisma } from '../generated/prisma/client';
import { prisma } from '../db';
import { base, call, signedInOwner, useTestServer } from './helpers';

useTestServer();

// Latitude 0.009 degrees is about 1 km. Names give the distance from "home".
const SPOTS = { home: 18.5, km3: 18.527, km10: 18.59, km30: 18.77, km80: 19.22 };
type Spot = keyof typeof SPOTS;

async function places() {
  const entries = await Promise.all(
    Object.entries(SPOTS).map(async ([name, latitude]) => {
      const row = await prisma.locality.create({
        data: { countryCode: 'IN', region: 'Maharashtra', city: 'Pune', name, latitude, longitude: 73.8123, source: 'test' },
      });
      return [name, row.id] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<Spot, string>;
}

const social = { intent: 'SOCIAL', discoveryEnabled: true, noticeVersion: DISCOVERY_NOTICE.version, ownerConsentAt: new Date() } as const;

/** Another owner with one discoverable dog, written straight to the database. */
async function other(
  localityId: string | null,
  {
    pet = {},
    profile = {},
    status = 'ACTIVE',
    intent = social,
  }: {
    pet?: Partial<Prisma.PetCreateWithoutOwnerInput>;
    profile?: Partial<Prisma.OwnerProfileUncheckedCreateWithoutUserInput>;
    status?: Prisma.UserCreateInput['status'];
    intent?: Prisma.PetIntentCreateWithoutPetInput;
  } = {},
) {
  const user = await prisma.user.create({
    data: {
      email: `${randomUUID()}@example.test`,
      passwordHash: 'unused',
      dateOfBirth: new Date('1990-01-01'),
      adultConfirmedAt: new Date(),
      status,
      profile: { create: { displayName: 'Ravi', localityId, ...profile } },
      pets: { create: { name: 'Rex', species: 'DOG', status: 'ACTIVE', ...pet, intents: { create: intent } } },
    },
    include: { pets: true },
  });
  return { ownerId: user.id, petId: user.pets[0]!.id };
}

/** A signed-in owner at home with a dog offered for social discovery, using the real routes. */
async function viewer(ids: Record<Spot, string>) {
  const owner = await signedInOwner('viewer@example.test');
  await call('/me', { localityId: ids.home }, { cookie: owner.cookie, method: 'PATCH' });
  const pet = await call('/pets', { species: 'DOG', name: 'Biscuit', temperament: ['CALM', 'PLAYFUL'] }, { cookie: owner.cookie });
  const petId = pet.body.data.id as string;
  await call(`/pets/${petId}`, { status: 'ACTIVE' }, { cookie: owner.cookie, method: 'PATCH' });
  const intent = { discoveryEnabled: true, acknowledgeDiscoveryNotice: true };
  assert.equal((await call(`/pets/${petId}/intents/SOCIAL`, intent, { cookie: owner.cookie, method: 'PUT' })).status, 200);
  const search = (extra: Record<string, unknown> = {}) => call('/discovery/search', { petId, ...extra }, { cookie: owner.cookie });
  const found = async (extra: Record<string, unknown> = {}) => (await search(extra)).body.data.map((c: { petId: string }) => c.petId);
  return { ...owner, petId, search, found };
}

describe('distance bands', () => {
  test('boundaries are inclusive and nothing beyond 50 km has a band', () => {
    assert.deepEqual(
      [0, 5000, 5001, 15000, 15001, 50000, 50001].map((m) => bandFor(m, false)),
      [1, 1, 2, 2, 3, 3, null],
    );
    assert.equal(bandFor(0, true), 0);
  });
});

describe('who may search', () => {
  test('needs sign-in, a verified account, an own pet that is itself discoverable, and a location', async () => {
    const ids = await places();
    const me = await viewer(ids);
    const stranger = await other(ids.home);
    assert.equal((await call('/discovery/search', { petId: me.petId })).status, 401);
    const pending = await signedInOwner('pending@example.test', { verify: false });
    assert.equal((await call('/discovery/search', { petId: me.petId }, { cookie: pending.cookie })).status, 403);
    assert.equal((await me.search({ petId: stranger.petId })).status, 404);

    for (const [change, undo] of [
      [{ status: 'PAUSED' }, { status: 'ACTIVE' }],
      [{ status: 'HIDDEN' }, { status: 'ACTIVE' }],
    ] as const) {
      await prisma.pet.update({ where: { id: me.petId }, data: change });
      assert.equal((await me.search()).body.error.code, 'PET_NOT_DISCOVERABLE');
      await prisma.pet.update({ where: { id: me.petId }, data: undo });
    }
    await prisma.petIntent.updateMany({ where: { petId: me.petId }, data: { noticeVersion: 'old' } });
    assert.equal((await me.search()).status, 409, 'an outdated notice must be acknowledged again');
    await prisma.petIntent.updateMany({ where: { petId: me.petId }, data: { noticeVersion: DISCOVERY_NOTICE.version } });

    await prisma.ownerProfile.update({ where: { userId: me.id }, data: { localityId: null } });
    assert.equal((await me.search()).body.error.code, 'LOCATION_REQUIRED');
  });

  test('offering a pet needs the notice, and turning it off does not', async () => {
    const ids = await places();
    const me = await viewer(ids);
    const put = (body: unknown) => call(`/pets/${me.petId}/intents/SOCIAL`, body, { cookie: me.cookie, method: 'PUT' });
    assert.equal((await put({ discoveryEnabled: true })).status, 400);
    assert.equal((await put({ discoveryEnabled: false })).status, 200);
    assert.equal((await me.search()).status, 409);
  });
});

describe('who appears', () => {
  test('nearest band first, within the chosen radius, never beyond 50 km', async () => {
    const ids = await places();
    const me = await viewer(ids);
    const at: Record<string, string> = {};
    for (const spot of ['km80', 'km30', 'km10', 'km3', 'home'] as const) at[spot] = (await other(ids[spot])).petId;

    const all = await me.search();
    assert.deepEqual(all.body.data.map((c: { petId: string; distanceBand: string }) => [c.petId, c.distanceBand]), [
      [at.home, DISTANCE_BANDS[0]],
      [at.km3, DISTANCE_BANDS[1]],
      [at.km10, DISTANCE_BANDS[2]],
      [at.km30, DISTANCE_BANDS[3]],
    ]);
    assert.deepEqual(await me.found({ radiusKm: 5 }), [at.home, at.km3]);
    assert.deepEqual(await me.found({ radiusKm: 15 }), [at.home, at.km3, at.km10]);
    assert.equal((await me.search({ radiusKm: 100 })).status, 400);
  });

  test('ineligible pets and owners are left out', async () => {
    const ids = await places();
    const me = await viewer(ids);
    const included = await other(ids.home);
    await other(null);
    await other(ids.home, { pet: { species: 'CAT' } });
    await other(ids.home, { pet: { status: 'PAUSED' } });
    await other(ids.home, { pet: { status: 'HIDDEN' } });
    await other(ids.home, { pet: { deletedAt: new Date() } });
    await other(ids.home, { intent: { ...social, discoveryEnabled: false } });
    await other(ids.home, { intent: { ...social, noticeVersion: 'old' } });
    await other(ids.home, { intent: { intent: 'BREEDING', eligibilityStatus: 'REVIEW_REQUIRED', ownerConsentAt: new Date() } });
    for (const status of ['PENDING_VERIFICATION', 'RESTRICTED', 'SUSPENDED', 'DELETION_REQUESTED', 'DELETED'] as const) {
      await other(ids.home, { status });
    }
    const iBlocked = await other(ids.home);
    const blockedMe = await other(ids.home);
    await prisma.block.createMany({
      data: [
        { blockerId: me.id, blockedId: iBlocked.ownerId },
        { blockerId: blockedMe.ownerId, blockedId: me.id },
      ],
    });
    const reported = await other(ids.home);
    await prisma.report.create({ data: { reporterId: me.id, targetOwnerId: reported.ownerId, category: 'OTHER' } });
    // A second pet of the viewer's own, also discoverable.
    await prisma.pet.create({ data: { ownerId: me.id, name: 'Mine', species: 'DOG', status: 'ACTIVE', intents: { create: social } } });

    assert.deepEqual(await me.found(), [included.petId]);
  });

  test('filters narrow the results', async () => {
    const ids = await places();
    const me = await viewer(ids);
    const a = await other(ids.home, { pet: { ageBand: 'ADULT', sizeClass: 'SMALL', activityLevel: 'HIGH', temperament: ['CALM'] } });
    const b = await other(ids.km3, { pet: { ageBand: 'SENIOR', sizeClass: 'LARGE', activityLevel: 'LOW', temperament: ['SHY'] } });
    for (const [filter, expected] of [
      [{ ageBands: ['ADULT'] }, [a.petId]],
      [{ sizeClasses: ['LARGE'] }, [b.petId]],
      [{ activityLevels: ['HIGH', 'LOW'] }, [a.petId, b.petId]],
      [{ temperament: ['SHY', 'CURIOUS'] }, [b.petId]],
      [{ ageBands: ['ADULT'], sizeClasses: ['LARGE'] }, []],
    ] as const) {
      assert.deepEqual(await me.found(filter), expected, JSON.stringify(filter));
    }
    assert.equal((await me.search({ species: 'CAT' })).status, 400, 'species always follows the searching pet');
    assert.equal((await me.search({ intent: 'BREEDING' })).status, 400);
  });

  test('a card carries only approved details, with no coordinates or private fields', async () => {
    const ids = await places();
    const me = await viewer(ids);
    const hidden = await other(ids.home, {
      pet: { dateOfBirth: new Date('2020-02-02'), temperament: ['CALM', 'SHY'], bio: 'Friendly.' },
    });
    const approved = randomUUID();
    await prisma.media.createMany({
      data: [
        { id: approved, ownerId: hidden.ownerId, petId: hidden.petId, kind: 'PET_PHOTO', moderationStatus: 'APPROVED', width: 1, height: 1, sizeBytes: 1 },
        { id: randomUUID(), ownerId: hidden.ownerId, petId: hidden.petId, kind: 'PET_PHOTO', width: 1, height: 1, sizeBytes: 1 },
      ],
    });
    await prisma.petIntent.create({ data: { petId: hidden.petId, intent: 'BREEDING', ownerConsentAt: new Date() } });

    const res = await me.search();
    const card = res.body.data[0];
    assert.deepEqual(Object.keys(card).sort(), [
      'activityLevel', 'ageBand', 'bio', 'breed', 'breedStatus', 'distanceBand', 'intent', 'name', 'owner', 'petId', 'photoIds',
      'place', 'sex', 'sharedTraits', 'sizeClass', 'species', 'temperament',
    ]);
    assert.deepEqual(card.photoIds, [approved]);
    assert.deepEqual(card.sharedTraits, ['CALM']);
    assert.equal(card.intent, 'SOCIAL');
    assert.deepEqual(card.owner, { id: hidden.ownerId, displayName: null });
    assert.equal(card.place, null);
    assert.doesNotMatch(JSON.stringify(res.body), /latitude|longitude|18\.5|73\.8123|2020-02-02|BREEDING|@example/);

    await prisma.ownerProfile.update({ where: { userId: hidden.ownerId }, data: { showLocation: true } });
    assert.equal((await me.search()).body.data[0].place, null, 'location display alone does not show a hidden profile’s area');
    await prisma.ownerProfile.update({ where: { userId: hidden.ownerId }, data: { profileVisible: true } });
    const shown = (await me.search()).body.data[0];
    assert.equal(shown.owner.displayName, 'Ravi');
    assert.deepEqual(shown.place, { city: 'Pune', locality: 'home' });
  });

  test('pages cover every match once, in order', async () => {
    const ids = await places();
    const me = await viewer(ids);
    for (let i = 0; i < 45; i++) await other(i < 12 ? ids.home : ids.km10);
    const seen: { petId: string; distanceBand: string }[] = [];
    let cursor: string | undefined;
    let pages = 0;
    do {
      const res = await me.search(cursor ? { cursor } : {});
      assert.ok(res.body.data.length <= 20);
      seen.push(...res.body.data);
      cursor = res.body.meta.nextCursor ?? undefined;
      pages++;
    } while (cursor);
    assert.equal(pages, 3);
    assert.equal(new Set(seen.map((c) => c.petId)).size, 45);
    assert.deepEqual(seen.map((c) => c.distanceBand), [...Array(12).fill('SAME_AREA'), ...Array(33).fill('FROM_5_TO_15_KM')]);
    assert.equal((await me.search({ cursor: 'nope' })).status, 400);
  });

  test('searching is rate-limited', async () => {
    const ids = await places();
    const me = await viewer(ids);
    const statuses = [];
    for (let i = 0; i < 61; i++) statuses.push((await me.search()).status);
    assert.deepEqual([statuses[59], statuses[60]], [200, 429]);
  });
});

describe('photos in discovery', () => {
  test('others can open an approved photo only while the pet is discoverable to them', async () => {
    const ids = await places();
    const me = await viewer(ids);
    const them = await other(ids.km80);
    const add = async (moderationStatus: 'APPROVED' | 'PENDING') => {
      const id = randomUUID();
      await saveFile(id, Buffer.from('jpeg'));
      await prisma.media.create({
        data: { id, ownerId: them.ownerId, petId: them.petId, kind: 'PET_PHOTO', moderationStatus, width: 1, height: 1, sizeBytes: 4 },
      });
      return id;
    };
    const approved = await add('APPROVED');
    const pending = await add('PENDING');
    const get = async (id: string) => (await fetch(`${base}/media/${id}`, { headers: { cookie: me.cookie } })).status;

    assert.deepEqual([await get(approved), await get(pending)], [200, 404]);
    await prisma.pet.update({ where: { id: them.petId }, data: { status: 'PAUSED' } });
    assert.equal(await get(approved), 404);
    await prisma.pet.update({ where: { id: them.petId }, data: { status: 'ACTIVE' } });
    await prisma.block.create({ data: { blockerId: them.ownerId, blockedId: me.id } });
    assert.equal(await get(approved), 404);
    await prisma.block.deleteMany();
    await prisma.user.update({ where: { id: me.id }, data: { status: 'RESTRICTED' } });
    assert.equal(await get(approved), 404);
  });
});
