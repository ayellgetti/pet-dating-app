import { BREEDING_NOTICE, DISCOVERY_NOTICE, MAX_PETS_PER_OWNER } from '@pet/types';
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { prisma } from '../db';
import { call, signedInOwner, useTestServer } from './helpers';

useTestServer();

const send = (method: string, path: string, cookie: string | undefined, body?: unknown) => call(path, body, { cookie, method });

async function ownerWithPet(email = 'owner@example.test') {
  const owner = await signedInOwner(email);
  const res = await call('/pets', { species: 'DOG', name: 'Biscuit' }, { cookie: owner.cookie });
  assert.equal(res.status, 201);
  return { ...owner, petId: res.body.data.id as string };
}

describe('pet profiles', () => {
  test('a new pet starts hidden and the owner sees every field', async () => {
    const { cookie } = await signedInOwner();
    const created = await call(
      '/pets',
      { species: 'DOG', name: ' Biscuit ', breedStatus: 'MIXED', sex: 'FEMALE', ageBand: 'ADULT', dateOfBirth: '2020-03-04', sizeClass: 'MEDIUM', temperament: ['CALM', 'PLAYFUL'], bio: 'Likes parks.' },
      { cookie },
    );
    assert.equal(created.status, 201);
    assert.equal(created.body.data.name, 'Biscuit');
    assert.equal(created.body.data.status, 'HIDDEN');
    assert.equal(created.body.data.dateOfBirth, '2020-03-04');
    assert.deepEqual(created.body.data.intents, []);
    await call('/pets', { species: 'CAT', name: 'Mochi' }, { cookie });
    const list = await call('/pets', undefined, { cookie });
    assert.deepEqual(list.body.data.map((p: { name: string }) => p.name), ['Biscuit', 'Mochi']);
  });

  test('fields that do not fit the species are rejected on create and on edit', async () => {
    const { cookie } = await signedInOwner();
    assert.equal((await call('/pets', { species: 'FISH', name: 'Blue', sizeClass: 'SMALL' }, { cookie })).status, 400);
    assert.equal((await call('/pets', { species: 'BIRD', name: 'Kiwi', sizeClass: 'SMALL' }, { cookie })).status, 400);
    const fish = await call('/pets', { species: 'FISH', name: 'Blue' }, { cookie });
    assert.equal(fish.status, 201);
    assert.equal((await send('PATCH', `/pets/${fish.body.data.id}`, cookie, { activityLevel: 'HIGH' })).status, 400);
  });

  test('invalid values and server-owned fields are rejected', async () => {
    const { cookie, petId } = await ownerWithPet();
    for (const body of [
      { species: 'TIGER', name: 'x' },
      { species: 'DOG' },
      { species: 'DOG', name: '  ' },
      { species: 'DOG', name: 'x', dateOfBirth: '2999-01-01' },
      { species: 'DOG', name: 'x', temperament: ['CALM', 'CALM'] },
      { species: 'DOG', name: 'x', temperament: ['FEROCIOUS'] },
      { species: 'DOG', name: 'x', ownerId: '00000000-0000-0000-0000-000000000000' },
    ]) {
      assert.equal((await call('/pets', body, { cookie })).status, 400, JSON.stringify(body));
    }
    for (const body of [{}, { species: 'CAT' }, { deletedAt: null }, { status: 'DELETED' }, { name: null }]) {
      assert.equal((await send('PATCH', `/pets/${petId}`, cookie, body)).status, 400, JSON.stringify(body));
    }
  });

  test('an owner can edit, pause, hide and clear fields', async () => {
    const { cookie, petId } = await ownerWithPet();
    for (const status of ['ACTIVE', 'PAUSED', 'HIDDEN']) {
      assert.equal((await send('PATCH', `/pets/${petId}`, cookie, { status })).body.data.status, status);
    }
    await send('PATCH', `/pets/${petId}`, cookie, { bio: 'hello', sizeClass: 'LARGE' });
    const cleared = await send('PATCH', `/pets/${petId}`, cookie, { bio: '', sizeClass: null });
    assert.equal(cleared.body.data.bio, null);
    assert.equal(cleared.body.data.sizeClass, null);
    assert.equal(cleared.body.data.name, 'Biscuit');
  });

  test('delete is soft: the pet disappears for the owner but the row is kept', async () => {
    const { cookie, petId } = await ownerWithPet();
    await send('PUT', `/pets/${petId}/intents/SOCIAL`, cookie, { discoveryEnabled: true, acknowledgeDiscoveryNotice: true });
    assert.equal((await send('DELETE', `/pets/${petId}`, cookie)).status, 204);
    assert.equal((await call(`/pets/${petId}`, undefined, { cookie })).status, 404);
    assert.equal((await send('PATCH', `/pets/${petId}`, cookie, { name: 'Ghost' })).status, 404);
    assert.equal((await send('DELETE', `/pets/${petId}`, cookie)).status, 404);
    assert.deepEqual((await call('/pets', undefined, { cookie })).body.data, []);
    const row = await prisma.pet.findUniqueOrThrow({ where: { id: petId }, include: { intents: true } });
    assert.ok(row.deletedAt);
    assert.equal(row.intents[0]?.discoveryEnabled, false);
  });

  test('the number of pets is capped, and deleted pets do not count', async () => {
    const { cookie, id, petId } = await ownerWithPet();
    await prisma.pet.createMany({ data: Array.from({ length: MAX_PETS_PER_OWNER - 1 }, (_, i) => ({ ownerId: id, name: `p${i}`, species: 'DOG' })) });
    assert.equal((await call('/pets', { species: 'DOG', name: 'one more' }, { cookie })).status, 409);
    await send('DELETE', `/pets/${petId}`, cookie);
    assert.equal((await call('/pets', { species: 'DOG', name: 'one more' }, { cookie })).status, 201);
  });

  test('another owner cannot see or change the pet', async () => {
    const asha = await ownerWithPet('asha@example.test');
    const ravi = await signedInOwner('ravi@example.test');
    const path = `/pets/${asha.petId}`;
    await send('PUT', `${path}/intents/SOCIAL`, asha.cookie, { discoveryEnabled: false });
    for (const [method, url, body] of [
      ['GET', path],
      ['PATCH', path, { name: 'Stolen' }],
      ['DELETE', path],
      ['PUT', `${path}/intents/SOCIAL`, { discoveryEnabled: true, acknowledgeDiscoveryNotice: true }],
      ['DELETE', `${path}/intents/SOCIAL`],
    ] as const) {
      assert.equal((await send(method, url, ravi.cookie, body)).status, 404, `${method} ${url}`);
      assert.equal((await send(method, url, undefined, body)).status, 401, `signed out ${method} ${url}`);
    }
    assert.deepEqual((await call('/pets', undefined, { cookie: ravi.cookie })).body.data, []);
    const mine = (await call(path, undefined, { cookie: asha.cookie })).body.data;
    assert.equal(mine.name, 'Biscuit');
    assert.equal(mine.intents[0].discoveryEnabled, false);
    assert.equal((await call('/pets/not-a-uuid', undefined, { cookie: ravi.cookie })).status, 404);
  });

  test('writing needs a verified account that is not awaiting deletion', async () => {
    const pending = await signedInOwner('pending@example.test', { verify: false });
    assert.equal((await call('/pets', { species: 'DOG', name: 'x' }, { cookie: pending.cookie })).status, 403);
    const { cookie, id, petId } = await ownerWithPet();
    for (const [status, expected] of [['RESTRICTED', 200], ['DELETION_REQUESTED', 403], ['SUSPENDED', 401]] as const) {
      await prisma.user.update({ where: { id }, data: { status } });
      assert.equal((await send('PATCH', `/pets/${petId}`, cookie, { bio: status })).status, expected, status);
    }
  });
});

describe('intents', () => {
  test('social and breeding are stored separately', async () => {
    const { cookie, petId } = await ownerWithPet();
    const social = await send('PUT', `/pets/${petId}/intents/SOCIAL`, cookie, { discoveryEnabled: true, acknowledgeDiscoveryNotice: true });
    assert.equal(social.status, 200);
    const both = await send('PUT', `/pets/${petId}/intents/BREEDING`, cookie, { acknowledgeNotice: true });
    assert.deepEqual(
      both.body.data.intents.map((i: Record<string, unknown>) => [i.intent, i.discoveryEnabled, i.eligibilityStatus, i.noticeVersion]),
      [
        ['SOCIAL', true, null, DISCOVERY_NOTICE.version],
        ['BREEDING', false, 'REVIEW_REQUIRED', BREEDING_NOTICE.version],
      ],
    );
    const removed = await send('DELETE', `/pets/${petId}/intents/SOCIAL`, cookie);
    assert.deepEqual(removed.body.data.intents.map((i: { intent: string }) => i.intent), ['BREEDING']);
  });

  test('breeding needs the notice, and the client cannot enable discovery or approve eligibility', async () => {
    const { cookie, petId } = await ownerWithPet();
    for (const body of [
      {},
      { acknowledgeNotice: false },
      { acknowledgeNotice: true, discoveryEnabled: true },
      { acknowledgeNotice: true, eligibilityStatus: 'APPROVED' },
    ]) {
      assert.equal((await send('PUT', `/pets/${petId}/intents/BREEDING`, cookie, body)).status, 400, JSON.stringify(body));
    }
    assert.equal((await send('PUT', `/pets/${petId}/intents/MATING`, cookie, {})).status, 404);
    assert.equal(await prisma.petIntent.count(), 0);
  });

  test('acknowledging again does not reset a review decision', async () => {
    const { cookie, petId } = await ownerWithPet();
    await send('PUT', `/pets/${petId}/intents/BREEDING`, cookie, { acknowledgeNotice: true });
    await prisma.petIntent.updateMany({ data: { eligibilityStatus: 'REJECTED' } });
    const again = await send('PUT', `/pets/${petId}/intents/BREEDING`, cookie, { acknowledgeNotice: true });
    assert.equal(again.body.data.intents[0].eligibilityStatus, 'REJECTED');
  });

  test('the database itself refuses discoverable breeding', async () => {
    const { cookie, petId } = await ownerWithPet();
    await send('PUT', `/pets/${petId}/intents/BREEDING`, cookie, { acknowledgeNotice: true });
    await assert.rejects(prisma.petIntent.updateMany({ data: { discoveryEnabled: true } }), /pet_intents_breeding_not_discoverable/);
  });
});
