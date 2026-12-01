import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { prisma } from '../db';
import { DEMO_OWNERS, DEMO_PASSWORD, DEMO_STAFF, seedDemo } from '../features/demo/seed';
import { call, useTestServer } from './helpers';

useTestServer();

const { NODE_ENV, DATABASE_URL } = process.env;
beforeEach(() => {
  process.env.NODE_ENV = 'development';
});
afterEach(() => {
  if (NODE_ENV === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = NODE_ENV;
  process.env.DATABASE_URL = DATABASE_URL;
});

async function signIn(email: string) {
  const login = await call('/auth/login', { email, password: DEMO_PASSWORD });
  assert.equal(login.status, 200, email);
  const cookie = login.cookie!;
  const get = (path: string) => call(path, undefined, { cookie });
  return { cookie, get };
}

const discover = async (owner: Awaited<ReturnType<typeof signIn>>) => {
  const petId: string = (await owner.get('/pets')).body.data[0].id;
  const found = (await call('/discovery/search', { petId }, { cookie: owner.cookie })).body.data;
  return { petId, found: found as { petId: string; name: string; photoIds: string[] }[] };
};

describe('demo data', () => {
  test('gives at least ten owners whose pets have photos and can find each other', async () => {
    assert.equal(await seedDemo(), 'loaded');
    assert.ok(DEMO_OWNERS.length >= 10);
    // The last owner has decided on nobody, so every other pet is offered to them.
    const { found } = await discover(await signIn(DEMO_OWNERS.at(-1)!.email));
    assert.equal(found.length, DEMO_OWNERS.length - 1);
    assert.ok(found.every((pet) => pet.photoIds.length === 1));
  });

  test('the first owner has matches, messages, a meetup to answer, and likes waiting', async () => {
    await seedDemo();
    const first = await signIn(DEMO_OWNERS[0]!.email);
    const matches = (await first.get('/matches')).body.data;
    assert.equal(matches.length, 2);
    assert.ok(matches.every((match: { lastMessage: unknown }) => match.lastMessage));
    assert.equal((await first.get('/meetups')).body.data.length, 1);
    const { petId, found } = await discover(first);
    assert.equal(found.length, DEMO_OWNERS.length - 3);
    // Liking back someone who already liked this pet makes a match at once.
    const waiting = found.find((pet) => pet.name === DEMO_OWNERS[3]!.pet.name)!;
    const liked = await call(`/pets/${petId}/like`, { targetPetId: waiting.petId }, { cookie: first.cookie });
    assert.ok(liked.body.data.matchId);
  });

  test('is spread over the last weeks, not all in one day', async () => {
    await seedDemo();
    const days = (await prisma.user.findMany({ select: { createdAt: true } })).map((user) => Math.floor((Date.now() - user.createdAt.getTime()) / 86_400_000));
    assert.ok(Math.max(...days) - Math.min(...days) >= 20);
    // A reply never comes before the match it belongs to.
    for (const match of await prisma.match.findMany({ include: { messages: true } })) {
      assert.ok(match.messages.every((message) => message.createdAt > match.createdAt));
    }
  });

  test('the staff account can moderate', async () => {
    await seedDemo();
    const staff = await signIn(DEMO_STAFF.email);
    assert.equal((await staff.get('/admin/media')).status, 200);
    assert.equal((await staff.get('/admin/audit-logs')).status, 200);
  });

  test('running it again changes nothing', async () => {
    await seedDemo();
    const before = [await prisma.user.count(), await prisma.message.count()];
    assert.equal(await seedDemo(), 'exists');
    assert.deepEqual([await prisma.user.count(), await prisma.message.count()], before);
  });

  test('refuses outside development, and any database that is not on this machine', async () => {
    process.env.NODE_ENV = 'production';
    await assert.rejects(seedDemo(), /NODE_ENV=development/);
    process.env.NODE_ENV = 'development';
    process.env.DATABASE_URL = 'postgresql://pet:x@db.example.com:5432/pet_dev';
    await assert.rejects(seedDemo(), /on this machine/);
    assert.equal(await prisma.user.count(), 0);
  });
});
