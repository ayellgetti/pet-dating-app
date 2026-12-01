import { MEETUP_MAX_DAYS_AHEAD, SAFETY_CHECKLIST } from '@pet/types';
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { prisma } from '../db';
import { matched, viewer, type Owner } from './discovery-helpers';
import { call, signedInOwner, useTestServer } from './helpers';

useTestServer();

type Person = { cookie: string };
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

async function planned() {
  const people = await matched();
  const terms = (extra: Record<string, unknown> = {}) => ({
    startsAt: inDays(3),
    localityId: people.ids.km3,
    placeType: 'PUBLIC_PARK',
    acknowledgeSafety: true,
    ...extra,
  });
  const propose = (me: Person | undefined, extra: Record<string, unknown> = {}) =>
    call(`/matches/${people.matchId}/meetups`, terms(extra), { cookie: me?.cookie });
  const id = async () => (await propose(people.asha)).body.data.id as string;
  return { ...people, terms, propose, id };
}

const patch = (me: Person | undefined, id: string, action: string, body: unknown = {}) =>
  call(`/meetups/${id}/${action}`, body, { cookie: me?.cookie, method: 'PATCH' });
const accept = (me: Person, id: string, version = 1) => patch(me, id, 'respond', { version, accept: true, acknowledgeSafety: true });
const list = async (me: Person, query = '') => (await call(`/meetups${query}`, undefined, { cookie: me.cookie })).body.data;
const feedback = (me: Person, id: string, body: unknown) => call(`/meetups/${id}/feedback`, body, { cookie: me.cookie });
/** Moves a meetup into the past, as time would. */
const happen = (id: string) => prisma.meetup.update({ where: { id }, data: { startsAt: new Date(Date.now() - 3_600_000) } });

describe('proposing and agreeing', () => {
  test('both owners must consent, each after the safety checklist', async () => {
    const { asha, ravi, propose, matchId } = await planned();
    const created = await propose(asha);
    assert.equal(created.status, 201);
    const { id } = created.body.data;
    assert.deepEqual(
      [created.body.data.status, created.body.data.proposedByMe, created.body.data.awaitingMe, created.body.data.matchId],
      ['PROPOSED', true, false, matchId],
    );
    assert.deepEqual(created.body.data.place, { countryCode: 'IN', region: 'Maharashtra', city: 'Pune', locality: 'km3' });
    assert.doesNotMatch(JSON.stringify(created.body), /latitude|longitude/);
    assert.equal((await list(ravi))[0].awaitingMe, true);

    assert.equal((await accept(asha, id)).status, 409, 'the proposer cannot accept their own plan');
    assert.equal((await patch(ravi, id, 'respond', { version: 1, accept: true })).status, 400, 'acceptance needs the checklist');
    const agreed = await accept(ravi, id);
    assert.equal(agreed.body.data.status, 'CONFIRMED');
    assert.equal((await accept(ravi, id)).status, 409);
    const events = await prisma.meetupEvent.findMany({ orderBy: { createdAt: 'asc' } });
    assert.deepEqual(events.map((e) => [e.action, e.actorId, e.safetyVersion]), [
      ['PROPOSED', asha.id, SAFETY_CHECKLIST.version],
      ['ACCEPTED', ravi.id, SAFETY_CHECKLIST.version],
    ]);
  });

  test('declining ends the plan and a new one can then be proposed', async () => {
    const { asha, ravi, propose, id } = await planned();
    const first = await id();
    assert.equal((await propose(ravi)).body.error.code, 'MEETUP_EXISTS');
    assert.equal((await patch(ravi, first, 'respond', { version: 1, accept: false })).body.data.status, 'DECLINED');
    assert.equal((await accept(ravi, first)).status, 409);
    assert.equal((await propose(asha)).status, 201);
  });

  test('two proposals at once leave one plan', async () => {
    const { asha, ravi, propose } = await planned();
    const results = await Promise.all([propose(asha), propose(ravi)]);
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
    assert.equal(await prisma.meetup.count(), 1);
  });

  test('only a future time, a listed area and a public kind of place are accepted', async () => {
    const { asha, propose } = await planned();
    const retired = await prisma.locality.create({
      data: { countryCode: 'IN', region: 'Maharashtra', city: 'Pune', name: 'gone', latitude: 18.5, longitude: 73.8, source: 'test', active: false },
    });
    for (const extra of [
      { startsAt: inDays(-1) },
      { startsAt: inDays(MEETUP_MAX_DAYS_AHEAD + 1) },
      { startsAt: 'tomorrow' },
      { placeType: 'HOME' },
      { localityId: retired.id },
      { localityId: '00000000-0000-0000-0000-000000000000' },
      { acknowledgeSafety: false },
      { address: '12 Some Street' },
    ]) {
      assert.equal((await propose(asha, extra)).status, 400, JSON.stringify(extra));
    }
    assert.equal(await prisma.meetup.count(), 0);
  });
});

describe('rescheduling and cancelling', () => {
  test('a change needs the other side to agree again, and stale answers are refused', async () => {
    const { asha, ravi, terms, id } = await planned();
    const meetup = await id();
    await accept(ravi, meetup);
    const moved = await patch(ravi, meetup, 'reschedule', terms({ version: 1, startsAt: inDays(5), placeType: 'DOG_PARK' }));
    assert.deepEqual([moved.body.data.status, moved.body.data.version, moved.body.data.proposedByMe], ['PROPOSED', 2, true]);
    const stale = await accept(asha, meetup, 1);
    assert.deepEqual([stale.status, stale.body.error.code], [409, 'MEETUP_CHANGED']);
    assert.equal((await patch(asha, meetup, 'reschedule', terms({ version: 1 }))).status, 409);
    assert.equal((await accept(asha, meetup, 2)).body.data.status, 'CONFIRMED');
    assert.equal((await prisma.meetupEvent.count()), 4);
  });

  test('either owner can cancel, repeatedly, and a cancelled plan stays cancelled', async () => {
    const { asha, ravi, terms, id } = await planned();
    const meetup = await id();
    await accept(ravi, meetup);
    for (let i = 0; i < 2; i++) assert.equal((await patch(ravi, meetup, 'cancel')).body.data.status, 'CANCELLED');
    assert.equal((await patch(asha, meetup, 'reschedule', terms({ version: 1 }))).status, 409);
    assert.equal((await accept(asha, meetup)).status, 409);
    assert.equal(await prisma.meetupEvent.count({ where: { action: 'CANCELLED' } }), 1);
  });

  test('a plan whose time has passed can no longer be changed', async () => {
    const { asha, ravi, terms, id } = await planned();
    const meetup = await id();
    await happen(meetup);
    for (const res of [await accept(ravi, meetup), await patch(asha, meetup, 'cancel'), await patch(asha, meetup, 'reschedule', terms({ version: 1 }))]) {
      assert.equal(res.status, 409);
    }
    assert.equal((await list(ravi))[0].past, true);
  });
});

describe('losing the match', () => {
  for (const [name, end] of [
    ['block', (asha: Owner, ravi: Owner) => call(`/owners/${ravi.id}/block`, undefined, { cookie: asha.cookie, method: 'POST' })],
    ['report', (asha: Owner, ravi: Owner) => call('/reports', { category: 'UNSAFE_MEETUP', targetOwnerId: ravi.id }, { cookie: asha.cookie })],
  ] as const) {
    test(`a ${name} cancels the plan at once and for good, and hides who it was with`, async () => {
      const { asha, ravi, id } = await planned();
      const meetup = await id();
      await accept(ravi, meetup);
      await end(asha, ravi);
      assert.equal((await prisma.meetup.findUniqueOrThrow({ where: { id: meetup } })).status, 'CANCELLED');
      for (const person of [asha, ravi]) {
        const [seen] = await list(person);
        assert.deepEqual([seen.status, seen.pet, seen.matchId], ['CANCELLED', null, null], 'both still learn it is off');
        assert.equal(seen.otherOwnerId, person.id === asha.id ? ravi.id : asha.id, 'so it can still be reported');
      }
      await prisma.block.deleteMany();
      await prisma.report.deleteMany();
      assert.equal((await list(ravi))[0].status, 'CANCELLED');
    });
  }

  test('unmatching cancels it, and a suspension is noticed when the other owner looks', async () => {
    const first = await planned();
    const meetup = await first.id();
    await call(`/matches/${first.matchId}/unmatch`, undefined, { cookie: first.ravi.cookie, method: 'POST' });
    assert.equal((await prisma.meetup.findUniqueOrThrow({ where: { id: meetup } })).status, 'CANCELLED');
    await prisma.match.update({ where: { id: first.matchId }, data: { status: 'ACTIVE' } });
    await prisma.meetup.update({ where: { id: meetup }, data: { status: 'CONFIRMED' } });

    await prisma.user.update({ where: { id: first.ravi.id }, data: { status: 'SUSPENDED' } });
    assert.equal((await list(first.asha))[0].status, 'CANCELLED');
    // One automatic entry for the unmatch, one for the suspension.
    assert.equal(await prisma.meetupEvent.count({ where: { actorId: null, action: 'CANCELLED' } }), 2);
  });

  test('a past meetup is left as it was', async () => {
    const { asha, ravi, id } = await planned();
    const meetup = await id();
    await accept(ravi, meetup);
    await happen(meetup);
    await call(`/owners/${ravi.id}/block`, undefined, { cookie: asha.cookie, method: 'POST' });
    assert.equal((await list(asha))[0].status, 'CONFIRMED');
    assert.equal((await feedback(asha, meetup, { outcome: 'MET', feltSafe: false })).status, 204, 'feedback survives a block');
  });
});

describe('feedback and access', () => {
  test('feedback is private, per owner, and only after a confirmed meetup', async () => {
    const { asha, ravi, id } = await planned();
    const meetup = await id();
    const body = { outcome: 'MET', feltSafe: true };
    assert.equal((await feedback(asha, meetup, body)).status, 409, 'not confirmed');
    await accept(ravi, meetup);
    assert.equal((await feedback(asha, meetup, body)).status, 409, 'not yet happened');
    await happen(meetup);
    assert.equal((await feedback(asha, meetup, { outcome: 'GREAT', feltSafe: true })).status, 400);
    assert.equal((await feedback(asha, meetup, body)).status, 204);
    assert.equal((await feedback(asha, meetup, { outcome: 'OTHER_DID_NOT_SHOW', feltSafe: true })).status, 204);
    assert.equal(await prisma.meetupFeedback.count(), 1);
    assert.equal((await list(asha))[0].feedbackGiven, true);
    const theirs = (await list(ravi))[0];
    assert.equal(theirs.feedbackGiven, false);
    assert.doesNotMatch(JSON.stringify(theirs), /OTHER_DID_NOT_SHOW|feltSafe/);
  });

  test('outsiders, signed-out and unverified accounts get nowhere', async () => {
    const { ids, ravi, terms, propose, id } = await planned();
    const meetup = await id();
    const stranger = await viewer(ids, 'stranger@example.test');
    assert.equal((await propose(stranger)).status, 404);
    assert.deepEqual(await list(stranger), []);
    for (const res of [
      await accept(stranger, meetup),
      await patch(stranger, meetup, 'cancel'),
      await patch(stranger, meetup, 'reschedule', terms({ version: 1 })),
      await feedback(stranger, meetup, { outcome: 'MET', feltSafe: true }),
    ]) {
      assert.equal(res.status, 404);
    }
    assert.equal((await patch(undefined, meetup, 'cancel')).status, 401);
    const pending = await signedInOwner('pending@example.test', { verify: false });
    assert.equal((await propose(pending)).status, 403);
    await prisma.user.update({ where: { id: ravi.id }, data: { status: 'RESTRICTED' } });
    assert.equal((await accept(ravi, meetup)).status, 403);
    assert.equal((await patch(ravi, meetup, 'cancel')).status, 200, 'cancelling is always allowed');
  });

  test('the list can be narrowed to one match', async () => {
    const { asha, matchId, id } = await planned();
    await id();
    assert.equal((await list(asha, `?matchId=${matchId}`)).length, 1);
    assert.equal((await list(asha, '?matchId=00000000-0000-0000-0000-000000000000')).length, 0);
  });
});
