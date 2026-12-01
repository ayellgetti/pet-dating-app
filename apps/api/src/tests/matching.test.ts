import { LIKES_PER_DAY } from '@pet/types';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { describe, test } from 'node:test';
import { saveFile } from '../features/media/storage';
import { prisma } from '../db';
import { other, places, viewer, type Spot } from './discovery-helpers';
import { base, call, signedInOwner, useTestServer } from './helpers';

useTestServer();

type Owner = Awaited<ReturnType<typeof viewer>>;
type Action = 'like' | 'pass' | 'save';

const react = (me: Owner, action: Action, targetPetId: string) =>
  call(`/pets/${me.petId}/${action}`, { targetPetId }, { cookie: me.cookie });
const undo = (me: Owner, targetPetId: string) =>
  call(`/pets/${me.petId}/reactions/${targetPetId}`, undefined, { cookie: me.cookie, method: 'DELETE' });
const get = (me: { cookie: string }, path: string) => call(path, undefined, { cookie: me.cookie });
const matchIds = async (me: Owner) => (await get(me, '/matches')).body.data.map((m: { matchId: string }) => m.matchId);

async function pair(): Promise<{ ids: Record<Spot, string>; asha: Owner; ravi: Owner }> {
  const ids = await places();
  return { ids, asha: await viewer(ids, 'asha@example.test'), ravi: await viewer(ids, 'ravi@example.test') };
}

async function matched() {
  const people = await pair();
  await react(people.asha, 'like', people.ravi.petId);
  const second = await react(people.ravi, 'like', people.asha.petId);
  return { ...people, matchId: second.body.data.matchId as string };
}

describe('like, pass and save', () => {
  test('one decision per pet pair; the latest wins; decided pets leave search until undone', async () => {
    const { asha, ravi } = await pair();
    assert.deepEqual(await asha.found(), [ravi.petId]);
    for (const action of ['pass', 'pass', 'save', 'like', 'like'] as const) {
      const res = await react(asha, action, ravi.petId);
      assert.equal(res.status, 200, action);
      assert.deepEqual(res.body.data, { action: action.toUpperCase(), matchId: null });
    }
    assert.equal(await prisma.reaction.count(), 1);
    assert.deepEqual(await asha.found(), []);
    assert.deepEqual(await ravi.found(), [asha.petId], 'the other side is not told and still sees the pet');
    assert.deepEqual((await get(ravi, '/matches')).body.data, []);
    for (let i = 0; i < 2; i++) assert.equal((await undo(asha, ravi.petId)).status, 204);
    assert.deepEqual(await asha.found(), [ravi.petId]);
  });

  test('saved pets are listed while they can still be discovered', async () => {
    const { ids, asha, ravi } = await pair();
    const second = await other(ids.km3);
    await react(asha, 'save', ravi.petId);
    await react(asha, 'save', second.petId);
    const saved = async () => (await get(asha, `/pets/${asha.petId}/saved`)).body.data.map((c: { petId: string }) => c.petId);
    assert.deepEqual((await saved()).sort(), [ravi.petId, second.petId].sort());
    await prisma.pet.update({ where: { id: second.petId }, data: { status: 'PAUSED' } });
    assert.deepEqual(await saved(), [ravi.petId]);
    await react(asha, 'like', ravi.petId);
    assert.deepEqual(await saved(), []);
  });

  test('only an eligible pet can be decided on, by an offered pet of your own', async () => {
    const { ids, asha, ravi } = await pair();
    const far = await other(ids.km80);
    const cat = await other(ids.home, { pet: { species: 'CAT' } });
    const paused = await other(ids.home, { pet: { status: 'PAUSED' } });
    const blocker = await other(ids.home);
    await prisma.block.create({ data: { blockerId: blocker.ownerId, blockedId: asha.id } });
    for (const target of [far.petId, cat.petId, paused.petId, blocker.petId, asha.petId, randomUUID()]) {
      for (const action of ['like', 'pass', 'save'] as const) assert.equal((await react(asha, action, target)).status, 404, `${action} ${target}`);
    }
    assert.equal((await call(`/pets/${asha.petId}/like`, { targetPetId: ravi.petId })).status, 401);
    assert.equal((await call(`/pets/${ravi.petId}/like`, { targetPetId: asha.petId }, { cookie: asha.cookie })).status, 404, 'not your pet');
    assert.equal((await call(`/pets/${asha.petId}/like`, { targetPetId: ravi.petId, intent: 'BREEDING' }, { cookie: asha.cookie })).status, 400);
    const pending = await signedInOwner('pending@example.test', { verify: false });
    assert.equal((await call(`/pets/${asha.petId}/like`, { targetPetId: ravi.petId }, { cookie: pending.cookie })).status, 403);
    await prisma.petIntent.updateMany({ where: { petId: asha.petId }, data: { discoveryEnabled: false } });
    assert.equal((await react(asha, 'like', ravi.petId)).body.error.code, 'PET_NOT_DISCOVERABLE');
    assert.equal(await prisma.reaction.count(), 0);
  });

  test('liking is capped per account per day; passing and repeating are not', async () => {
    const { asha, ravi } = await pair();
    await prisma.likeEvent.createMany({ data: Array.from({ length: LIKES_PER_DAY - 1 }, () => ({ ownerId: asha.id })) });
    assert.equal((await react(asha, 'like', ravi.petId)).status, 200);
    assert.equal((await react(asha, 'like', ravi.petId)).status, 200, 'repeating is free');
    await undo(asha, ravi.petId);
    const refused = await react(asha, 'like', ravi.petId);
    assert.deepEqual([refused.status, refused.body.error.code], [429, 'LIKE_LIMIT'], 'taking a like back does not free the allowance');
    assert.equal(await prisma.reaction.count(), 0, 'a refused like records nothing');
    assert.equal((await react(asha, 'pass', ravi.petId)).status, 200);

    await prisma.likeEvent.updateMany({ data: { createdAt: new Date(Date.now() - 25 * 3_600_000) } });
    assert.equal((await react(asha, 'like', ravi.petId)).status, 200);
    assert.equal(await prisma.likeEvent.count(), 1, 'expired entries are removed');
  });
});

describe('matches', () => {
  test('a mutual like makes one match, shown to both, with one notification each', async () => {
    const { asha, ravi } = await pair();
    assert.equal((await react(asha, 'like', ravi.petId)).body.data.matchId, null);
    assert.equal(await prisma.notification.count(), 0);
    const matchId = (await react(ravi, 'like', asha.petId)).body.data.matchId;
    assert.ok(matchId);
    for (let i = 0; i < 2; i++) assert.equal((await react(asha, 'like', ravi.petId)).body.data.matchId, matchId);
    assert.equal(await prisma.match.count(), 1);
    assert.equal(await prisma.notification.count(), 2);

    const mine = (await get(asha, '/matches')).body.data[0];
    assert.deepEqual([mine.matchId, mine.intent, mine.myPetId, mine.pet.petId, mine.pet.distanceBand], [matchId, 'SOCIAL', asha.petId, ravi.petId, 'SAME_AREA']);
    assert.deepEqual((await get(ravi, `/matches/${matchId}`)).body.data.pet.petId, asha.petId);
    assert.doesNotMatch(JSON.stringify(mine), /latitude|longitude|dateOfBirth|@example/);
  });

  test('likes sent at the same moment still make exactly one match', async () => {
    const { asha, ravi } = await pair();
    for (let round = 0; round < 5; round++) {
      await prisma.notification.deleteMany();
      await prisma.match.deleteMany();
      await prisma.reaction.deleteMany();
      const [a, b] = await Promise.all([react(asha, 'like', ravi.petId), react(ravi, 'like', asha.petId)]);
      assert.deepEqual([a.status, b.status], [200, 200]);
      assert.equal(await prisma.match.count(), 1, `round ${round}`);
      assert.equal(await prisma.notification.count(), 2);
    }
  });

  test('an owner who turned match notifications off gets none', async () => {
    const { asha, ravi } = await pair();
    await call('/me', { notifyMatches: false }, { cookie: ravi.cookie, method: 'PATCH' });
    await react(asha, 'like', ravi.petId);
    await react(ravi, 'like', asha.petId);
    assert.deepEqual((await prisma.notification.findMany()).map((n) => n.ownerId), [asha.id]);
  });

  test('once matched, the decision cannot be changed', async () => {
    const { asha, ravi, matchId } = await matched();
    for (const res of [await react(asha, 'pass', ravi.petId), await react(asha, 'save', ravi.petId), await undo(asha, ravi.petId)]) {
      assert.deepEqual([res.status, res.body.error.code], [409, 'ALREADY_MATCHED']);
    }
    await prisma.match.update({ where: { id: matchId }, data: { status: 'ENDED' } });
    assert.equal((await react(asha, 'like', ravi.petId)).body.data.matchId, null, 'an ended match is not revived');
    assert.deepEqual(await matchIds(asha), []);
  });

  test('a block, a report, an inactive owner or a hidden or deleted pet takes the match away from both', async () => {
    const { asha, ravi, matchId } = await matched();
    const seen = async () => [
      (await matchIds(asha)).length,
      (await matchIds(ravi)).length,
      (await get(asha, `/matches/${matchId}`)).status,
      (await get(asha, '/notifications')).body.data.length,
    ];
    const shown = [1, 1, 200, 1];
    const gone = [0, 0, 404, 0];
    assert.deepEqual(await seen(), shown);
    for (const [label, apply, revert] of [
      ['block', () => prisma.block.create({ data: { blockerId: ravi.id, blockedId: asha.id } }), () => prisma.block.deleteMany()],
      ['reported by me', () => prisma.report.create({ data: { reporterId: asha.id, targetOwnerId: ravi.id, category: 'OTHER' } }), () => prisma.report.deleteMany()],
      ['reported by them', () => prisma.report.create({ data: { reporterId: ravi.id, targetOwnerId: asha.id, category: 'OTHER' } }), () => prisma.report.deleteMany()],
      ['hidden pet', () => prisma.pet.update({ where: { id: ravi.petId }, data: { status: 'HIDDEN' } }), () => prisma.pet.update({ where: { id: ravi.petId }, data: { status: 'ACTIVE' } })],
      ['deleted pet', () => prisma.pet.update({ where: { id: asha.petId }, data: { deletedAt: new Date() } }), () => prisma.pet.update({ where: { id: asha.petId }, data: { deletedAt: null } })],
    ] as const) {
      await apply();
      assert.deepEqual(await seen(), gone, label);
      await revert();
      assert.deepEqual(await seen(), shown, `${label} reverted`);
    }
    await prisma.user.update({ where: { id: ravi.id }, data: { status: 'SUSPENDED' } });
    assert.deepEqual([(await matchIds(asha)).length, (await get(asha, '/notifications')).body.data.length], [0, 0]);
  });

  test('a paused pet stays matched, and its approved photo stays readable to the match only', async () => {
    const { ids, asha, ravi } = await matched();
    const photo = randomUUID();
    await saveFile(photo, Buffer.from('jpeg'));
    await prisma.media.create({
      data: { id: photo, ownerId: ravi.id, petId: ravi.petId, kind: 'PET_PHOTO', moderationStatus: 'APPROVED', width: 1, height: 1, sizeBytes: 4 },
    });
    await prisma.pet.update({ where: { id: ravi.petId }, data: { status: 'PAUSED' } });
    assert.equal((await matchIds(asha)).length, 1);
    const open = async (cookie: string) => (await fetch(`${base}/media/${photo}`, { headers: { cookie } })).status;
    assert.equal(await open(asha.cookie), 200);
    const stranger = await viewer(ids, 'stranger@example.test');
    assert.equal(await open(stranger.cookie), 404);
  });

  test('only participants can see a match or its notification', async () => {
    const { ids, asha, matchId } = await matched();
    const stranger = await viewer(ids, 'stranger@example.test');
    assert.deepEqual(await matchIds(stranger), []);
    assert.equal((await get(stranger, `/matches/${matchId}`)).status, 404);
    assert.equal((await call(`/matches/${matchId}`)).status, 401);
    assert.deepEqual((await get(stranger, '/notifications')).body.data, []);
    const note = (await get(asha, '/notifications')).body.data[0];
    assert.deepEqual([note.type, note.matchId, note.readAt], ['MATCH_CREATED', matchId, null]);
    assert.equal((await call(`/notifications/${note.id}/read`, {}, { cookie: stranger.cookie })).status, 404);
    assert.equal((await call(`/notifications/${note.id}/read`, {}, { cookie: asha.cookie })).status, 204);
    assert.ok((await get(asha, '/notifications')).body.data[0].readAt);
  });

  test('the database refuses a breeding match and a pair written the wrong way round', async () => {
    const { asha, ravi } = await pair();
    const [low, high] = [asha, ravi].sort((x, y) => (x.petId < y.petId ? -1 : 1)) as [Owner, Owner];
    const row = { petAId: low.petId, petBId: high.petId, ownerAId: low.id, ownerBId: high.id, intent: 'SOCIAL' as const };
    await assert.rejects(prisma.match.create({ data: { ...row, intent: 'BREEDING' } }), /matches_social_only/);
    await assert.rejects(prisma.match.create({ data: { ...row, petAId: high.petId, petBId: low.petId } }), /matches_pet_order/);
    await assert.rejects(
      prisma.reaction.create({ data: { actorOwnerId: low.id, actorPetId: low.petId, targetPetId: high.petId, intent: 'BREEDING', action: 'LIKE' } }),
      /likes_social_only/,
    );
  });
});
