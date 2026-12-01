import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import sharp from 'sharp';
import { prisma } from '../db';
import { base, call, signedInOwner, useTestServer } from './helpers';

useTestServer();

const send = (method: string, path: string, cookie?: string, body?: unknown) => call(path, body, { cookie, method });
const report = (cookie: string | undefined, body: unknown) => call('/reports', body, { cookie });

/** Two owners with shown profiles. */
async function twoOwners() {
  const asha = await signedInOwner('asha@example.test');
  const ravi = await signedInOwner('ravi@example.test');
  for (const o of [asha, ravi]) await send('PATCH', '/me', o.cookie, { profileVisible: true });
  return { asha, ravi };
}

describe('blocking', () => {
  test('a block hides profile and avatar in both directions, and unblocking restores them', async () => {
    const { asha, ravi } = await twoOwners();
    const image = await sharp({ create: { width: 10, height: 10, channels: 3, background: '#000' } }).jpeg().toBuffer();
    const upload = await fetch(`${base}/me/avatar`, {
      method: 'POST',
      headers: { 'content-type': 'image/jpeg', cookie: asha.cookie },
      body: new Uint8Array(image),
    });
    const avatarId = (await upload.json()).data.id as string;
    await prisma.media.update({ where: { id: avatarId }, data: { moderationStatus: 'APPROVED' } });
    const seen = async () => [
      (await call(`/owners/${asha.id}/public`, undefined, { cookie: ravi.cookie })).status,
      (await fetch(`${base}/media/${avatarId}`, { headers: { cookie: ravi.cookie } })).status,
      (await call(`/owners/${ravi.id}/public`, undefined, { cookie: asha.cookie })).status,
    ];
    assert.deepEqual(await seen(), [200, 200, 200]);

    for (const [blocker, blocked] of [[asha, ravi], [ravi, asha]] as const) {
      assert.equal((await send('POST', `/owners/${blocked.id}/block`, blocker.cookie)).status, 204);
      assert.deepEqual(await seen(), [404, 404, 404]);
      assert.equal((await send('DELETE', `/owners/${blocked.id}/block`, blocker.cookie)).status, 204);
      assert.deepEqual(await seen(), [200, 200, 200]);
    }

    // A report separates the two as well, whichever of them filed it.
    for (const [reporter, reported] of [[asha, ravi], [ravi, asha]] as const) {
      assert.equal((await report(reporter.cookie, { category: 'HARASSMENT', targetOwnerId: reported.id })).status, 201);
      assert.deepEqual(await seen(), [404, 404, 404]);
      await prisma.report.deleteMany();
    }
    const bystander = await signedInOwner('bystander@example.test');
    await report(ravi.cookie, { category: 'HARASSMENT', targetOwnerId: asha.id });
    assert.equal((await call(`/owners/${asha.id}/public`, undefined, { cookie: bystander.cookie })).status, 200, 'others are unaffected');
  });

  test('blocking and unblocking can be repeated; self, unknown and signed-out requests are refused', async () => {
    const { asha, ravi } = await twoOwners();
    for (let i = 0; i < 2; i++) assert.equal((await send('POST', `/owners/${ravi.id}/block`, asha.cookie)).status, 204);
    assert.equal(await prisma.block.count(), 1);
    for (let i = 0; i < 2; i++) assert.equal((await send('DELETE', `/owners/${ravi.id}/block`, asha.cookie)).status, 204);
    assert.equal((await send('POST', `/owners/${asha.id}/block`, asha.cookie)).status, 400);
    assert.equal((await send('POST', '/owners/00000000-0000-0000-0000-000000000000/block', asha.cookie)).status, 404);
    assert.equal((await send('POST', '/owners/nope/block', asha.cookie)).status, 404);
    assert.equal((await send('POST', `/owners/${ravi.id}/block`)).status, 401);
    await assert.rejects(prisma.block.create({ data: { blockerId: asha.id, blockedId: asha.id } }), /blocks_not_self/);
  });

  test('only the blocker can remove a block, and each owner lists only their own', async () => {
    const { asha, ravi } = await twoOwners();
    await send('POST', `/owners/${ravi.id}/block`, asha.cookie);
    await send('DELETE', `/owners/${asha.id}/block`, ravi.cookie);
    assert.equal(await prisma.block.count(), 1);
    assert.deepEqual((await call('/me/blocks', undefined, { cookie: ravi.cookie })).body.data, []);
    const mine = (await call('/me/blocks', undefined, { cookie: asha.cookie })).body.data;
    assert.deepEqual([mine[0].ownerId, mine[0].displayName], [ravi.id, 'Asha']);
    await send('PATCH', '/me', ravi.cookie, { profileVisible: false });
    assert.equal((await call('/me/blocks', undefined, { cookie: asha.cookie })).body.data[0].displayName, null);
  });

  test('safety actions are open to unverified accounts too', async () => {
    const { ravi } = await twoOwners();
    const pending = await signedInOwner('pending@example.test', { verify: false });
    assert.equal((await send('POST', `/owners/${ravi.id}/block`, pending.cookie)).status, 204);
    assert.equal((await report(pending.cookie, { category: 'OTHER' })).status, 201);
  });
});

describe('reports', () => {
  test('an owner, a pet, or the platform can be reported', async () => {
    const { asha, ravi } = await twoOwners();
    const petId = (await call('/pets', { species: 'DOG', name: 'Rex' }, { cookie: ravi.cookie })).body.data.id;
    const owner = await report(asha.cookie, { category: 'HARASSMENT', targetOwnerId: ravi.id, details: ' rude ' });
    assert.equal(owner.status, 201);
    assert.deepEqual(Object.keys(owner.body.data).sort(), ['createdAt', 'id', 'status']);
    assert.equal((await report(asha.cookie, { category: 'ANIMAL_ABUSE_OR_NEGLECT', targetPetId: petId })).status, 201);
    assert.equal((await report(asha.cookie, { category: 'OTHER' })).status, 201);
    const rows = await prisma.report.findMany({ orderBy: { createdAt: 'asc' } });
    assert.deepEqual(
      rows.map((r) => [r.reporterId, r.targetOwnerId, r.targetPetId, r.status, r.details]),
      [
        [asha.id, ravi.id, null, 'NEW', 'rude'],
        [asha.id, ravi.id, petId, 'NEW', null],
        [asha.id, null, null, 'NEW', null],
      ],
    );
  });

  test('a block does not stop either side reporting the other', async () => {
    const { asha, ravi } = await twoOwners();
    await send('POST', `/owners/${ravi.id}/block`, asha.cookie);
    assert.equal((await report(asha.cookie, { category: 'HARASSMENT', targetOwnerId: ravi.id })).status, 201);
    assert.equal((await report(ravi.cookie, { category: 'HARASSMENT', targetOwnerId: asha.id })).status, 201);
  });

  test('bad, self-directed, unknown and signed-out reports are refused', async () => {
    const { asha, ravi } = await twoOwners();
    const own = (await call('/pets', { species: 'DOG', name: 'Mine' }, { cookie: asha.cookie })).body.data.id;
    const gone = (await call('/pets', { species: 'DOG', name: 'Gone' }, { cookie: ravi.cookie })).body.data.id;
    await send('DELETE', `/pets/${gone}`, ravi.cookie);
    const missing = '00000000-0000-0000-0000-000000000000';
    const cases: [unknown, number][] = [
      [{ category: 'RUDE' }, 400],
      [{ category: 'OTHER', targetOwnerId: ravi.id, targetPetId: gone }, 400],
      [{ category: 'OTHER', status: 'CLOSED' }, 400],
      [{ category: 'OTHER', reporterId: ravi.id }, 400],
      [{ category: 'OTHER', details: 'x'.repeat(2001) }, 400],
      [{ category: 'OTHER', targetOwnerId: asha.id }, 400],
      [{ category: 'OTHER', targetPetId: own }, 400],
      [{ category: 'OTHER', targetOwnerId: missing }, 404],
      [{ category: 'OTHER', targetPetId: gone }, 404],
    ];
    for (const [body, expected] of cases) assert.equal((await report(asha.cookie, body)).status, expected, JSON.stringify(body));
    assert.equal(await prisma.report.count(), 0);
    assert.equal((await report(undefined, { category: 'OTHER' })).status, 401);
  });

  test('reports are rate-limited', async () => {
    const { cookie } = await signedInOwner();
    const statuses = [];
    for (let i = 0; i < 11; i++) statuses.push((await report(cookie, { category: 'OTHER' })).status);
    assert.deepEqual(statuses, [...Array(10).fill(201), 429]);
  });
});
