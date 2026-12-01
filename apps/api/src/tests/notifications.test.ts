import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { prisma } from '../db';
import { matched, type Owner } from './discovery-helpers';
import { call, useTestServer } from './helpers';

useTestServer();

type Notice = { id: string; type: string; matchId: string | null; petName: string | null; readAt: string | null };

async function setup() {
  const people = await matched();
  // Matching has its own tests; start from a clean list.
  await prisma.notification.deleteMany();
  const say = (me: Owner, body = 'hello') => call(`/matches/${people.matchId}/messages`, { body }, { cookie: me.cookie });
  const propose = (me: Owner) =>
    call(
      `/matches/${people.matchId}/meetups`,
      { startsAt: new Date(Date.now() + 3 * 86_400_000).toISOString(), localityId: people.ids.km3, placeType: 'PUBLIC_PARK', acknowledgeSafety: true },
      { cookie: me.cookie },
    );
  return { ...people, say, propose };
}
const notices = async (me: Owner): Promise<Notice[]> => (await call('/notifications', undefined, { cookie: me.cookie })).body.data;
const types = async (me: Owner) => (await notices(me)).map((n) => n.type);
const turnOff = (me: Owner, setting: string) => call('/me', { [setting]: false }, { cookie: me.cookie, method: 'PATCH' });
const change = (me: Owner, id: string, action: string, body: unknown = {}) =>
  call(`/meetups/${id}/${action}`, body, { cookie: me.cookie, method: 'PATCH' });

describe('message notices', () => {
  test('only the other owner is told, about the latest message only, with no message text', async () => {
    const { asha, ravi, say, matchId } = await setup();
    await say(asha, 'a secret plan');
    await say(asha, 'and more');
    assert.deepEqual(await types(asha), []);
    const [notice, ...rest] = await notices(ravi);
    assert.equal(rest.length, 0);
    assert.deepEqual([notice!.type, notice!.matchId, notice!.petName, notice!.readAt], ['MESSAGE_RECEIVED', matchId, 'Biscuit', null]);
    assert.doesNotMatch(JSON.stringify(await notices(ravi)), /secret/);
    await call(`/notifications/${notice!.id}/read`, {}, { cookie: ravi.cookie });
    await say(asha);
    assert.deepEqual((await notices(ravi)).map((n) => n.readAt), [null], 'a newer message replaces even a read notice');
  });

  test('both owners writing at the same moment both get through', async () => {
    const { asha, ravi, say } = await setup();
    for (let round = 0; round < 5; round++) {
      const results = await Promise.all([say(asha), say(ravi)]);
      assert.deepEqual(results.map((r) => r.status), [201, 201], `round ${round}`);
    }
  });

  test('turning messages off stops them', async () => {
    const { asha, ravi, say } = await setup();
    await turnOff(ravi, 'notifyMessages');
    assert.equal((await say(asha)).status, 201);
    assert.deepEqual(await types(ravi), []);
  });
});

describe('pictures on notices', () => {
  test('carry the other pet’s approved photo only', async () => {
    const { asha, ravi, say } = await setup();
    const media = (moderationStatus: 'PENDING' | 'APPROVED') =>
      prisma.media.create({
        data: { id: crypto.randomUUID(), ownerId: asha.id, petId: asha.petId, kind: 'PET_PHOTO', moderationStatus, width: 1, height: 1, sizeBytes: 1 },
      });
    await media('PENDING');
    await say(asha);
    const photo = async () => (await call('/notifications', undefined, { cookie: ravi.cookie })).body.data[0].petPhotoId;
    assert.equal(await photo(), null);
    const approved = await media('APPROVED');
    assert.equal(await photo(), approved.id);
  });
});

describe('meetup notices', () => {
  test('each change tells the other owner', async () => {
    const { asha, ravi, ids, propose } = await setup();
    const id = (await propose(asha)).body.data.id as string;
    assert.deepEqual([await types(asha), await types(ravi)], [[], ['MEETUP_PROPOSED']]);
    await change(ravi, id, 'respond', { version: 1, accept: true, acknowledgeSafety: true });
    assert.deepEqual(await types(asha), ['MEETUP_ACCEPTED']);
    const terms = { version: 1, startsAt: new Date(Date.now() + 5 * 86_400_000).toISOString(), localityId: ids.km3, placeType: 'DOG_PARK', acknowledgeSafety: true };
    await change(asha, id, 'reschedule', terms);
    assert.equal((await types(ravi))[0], 'MEETUP_RESCHEDULED');
    await change(ravi, id, 'respond', { version: 2, accept: false });
    assert.equal((await types(asha))[0], 'MEETUP_DECLINED');

    const next = (await propose(asha)).body.data.id as string;
    await change(asha, next, 'cancel');
    await change(asha, next, 'cancel');
    assert.deepEqual((await types(ravi)).filter((t) => t === 'MEETUP_CANCELLED').length, 1, 'cancelling twice tells once');
    assert.ok(!(await types(asha)).includes('MEETUP_CANCELLED'));
  });

  test('repeating a change cannot bury the other notices', async () => {
    const { asha, ravi, ids, say, propose } = await setup();
    await say(asha);
    const id = (await propose(asha)).body.data.id as string;
    const terms = { startsAt: new Date(Date.now() + 5 * 86_400_000).toISOString(), localityId: ids.km3, placeType: 'DOG_PARK', acknowledgeSafety: true };
    for (let version = 1; version <= 10; version++) {
      assert.equal((await change(asha, id, 'reschedule', { ...terms, version })).status, 200);
      // Read ones must not pile up either.
      if (version === 5) await prisma.notification.updateMany({ data: { readAt: new Date() } });
    }
    assert.deepEqual((await types(ravi)).sort(), ['MEETUP_PROPOSED', 'MEETUP_RESCHEDULED', 'MESSAGE_RECEIVED']);
  });

  test('turning meetups off still reports a cancellation', async () => {
    const { asha, ravi, propose } = await setup();
    await turnOff(ravi, 'notifyMeetups');
    const id = (await propose(asha)).body.data.id as string;
    assert.deepEqual(await types(ravi), []);
    await change(asha, id, 'cancel');
    assert.deepEqual(await types(ravi), ['MEETUP_CANCELLED']);
  });

  test('after a block both learn of the cancellation and nothing else about the match', async () => {
    const { asha, ravi, say, propose } = await setup();
    await propose(asha);
    await say(asha);
    await call(`/owners/${asha.id}/block`, {}, { cookie: ravi.cookie });
    for (const person of [asha, ravi]) {
      assert.deepEqual(
        (await notices(person)).map((n) => [n.type, n.matchId, n.petName]),
        [['MEETUP_CANCELLED', null, null]],
      );
    }
  });

  test('a plan that stopped being possible is noticed when notices are read', async () => {
    const { asha, ravi, propose } = await setup();
    await propose(asha);
    await prisma.user.update({ where: { id: asha.id }, data: { status: 'SUSPENDED' } });
    assert.deepEqual(await types(ravi), ['MEETUP_CANCELLED']);
    assert.equal((await prisma.meetup.findFirstOrThrow()).status, 'CANCELLED');
  });
});
