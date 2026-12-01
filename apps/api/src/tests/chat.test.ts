import { MESSAGES_PER_MINUTE } from '@pet/types';
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { prisma } from '../db';
import { matched, react, viewer, type Owner } from './discovery-helpers';
import { call, signedInOwner, useTestServer } from './helpers';

useTestServer();

type Person = { cookie: string };
const send = (me: Person | undefined, matchId: string, body: unknown) =>
  call(`/matches/${matchId}/messages`, typeof body === 'string' ? { body } : body, { cookie: me?.cookie, method: 'POST' });
const read = (me: Person | undefined, matchId: string, query = '') => call(`/matches/${matchId}/messages${query}`, undefined, { cookie: me?.cookie });
const unmatch = (me: Person | undefined, matchId: string) => call(`/matches/${matchId}/unmatch`, undefined, { cookie: me?.cookie, method: 'POST' });
/** What each side can currently do with the match. */
const access = async (matchId: string, people: Owner[]) =>
  Promise.all(people.map(async (p) => [(await read(p, matchId)).status, (await send(p, matchId, 'still here?')).status]));

describe('match chat', () => {
  test('both owners read the same messages, newest first, with only the fields they need', async () => {
    const { asha, ravi, matchId } = await matched();
    assert.equal((await send(asha, matchId, '  Walk on Sunday?  ')).status, 201);
    const reply = await send(ravi, matchId, 'Yes, at the park.\nMorning?');
    assert.deepEqual(Object.keys(reply.body.data).sort(), ['body', 'createdAt', 'id', 'mine']);
    const seen = (await read(asha, matchId)).body.data;
    assert.deepEqual(seen.map((m: { body: string; mine: boolean }) => [m.body, m.mine]), [
      ['Yes, at the park.\nMorning?', false],
      ['Walk on Sunday?', true],
    ]);
    assert.deepEqual((await read(ravi, matchId)).body.data.map((m: { mine: boolean }) => m.mine), [true, false]);
  });

  test('the match list carries the latest message, shortened, and says who wrote it', async () => {
    const { asha, ravi, matchId } = await matched();
    const latest = async (me: Owner) => (await call('/matches', undefined, { cookie: me.cookie })).body.data[0].lastMessage;
    assert.equal(await latest(asha), null);
    await send(asha, matchId, 'first');
    await send(ravi, matchId, 'y'.repeat(300));
    const seen = await latest(asha);
    assert.deepEqual(Object.keys(seen).sort(), ['body', 'createdAt', 'mine']);
    assert.deepEqual([seen.body, seen.mine], ['y'.repeat(140), false]);
    assert.equal((await latest(ravi)).mine, true);
    assert.equal((await call(`/matches/${matchId}`, undefined, { cookie: asha.cookie })).body.data.lastMessage.mine, false);
  });

  test('only the two owners can read or write', async () => {
    const { ids, asha, matchId } = await matched();
    await send(asha, matchId, 'private');
    const stranger = await viewer(ids, 'stranger@example.test');
    assert.deepEqual(await access(matchId, [stranger]), [[404, 404]]);
    assert.equal((await read(undefined, matchId)).status, 401);
    assert.equal((await send(undefined, matchId, 'x')).status, 401);
    const pending = await signedInOwner('pending@example.test', { verify: false });
    assert.equal((await read(pending, matchId)).status, 403);
    assert.equal((await send(pending, matchId, 'x')).status, 403);
    assert.equal(await prisma.message.count(), 1);
  });

  test('empty, oversized and unexpected content is refused', async () => {
    const { asha, ravi, matchId } = await matched();
    for (const body of [{ body: '' }, { body: '   ' }, { body: 'x'.repeat(2001) }, { body: 'a\u0000b' }, {}, { body: 'hi', senderOwnerId: ravi.id }]) {
      assert.equal((await send(asha, matchId, body)).status, 400, JSON.stringify(body).slice(0, 40));
    }
    assert.equal((await send(asha, matchId, 'x'.repeat(2000))).status, 201);
  });

  test('older messages come in further pages', async () => {
    const { asha, matchId } = await matched();
    const start = Date.now() - 3_600_000;
    await prisma.message.createMany({
      data: Array.from({ length: 55 }, (_, i) => ({ matchId, senderOwnerId: asha.id, body: `m${i}`, createdAt: new Date(start + i) })),
    });
    const first = await read(asha, matchId);
    const second = await read(asha, matchId, `?cursor=${first.body.meta.nextCursor}`);
    assert.deepEqual(
      [...first.body.data, ...second.body.data].map((m: { body: string }) => m.body),
      Array.from({ length: 55 }, (_, i) => `m${54 - i}`),
    );
    assert.equal(second.body.meta.nextCursor, null);
  });

  test('sending is capped per account per minute, and the other owner is unaffected', async () => {
    const { asha, ravi, matchId } = await matched();
    await prisma.message.createMany({
      data: Array.from({ length: MESSAGES_PER_MINUTE - 1 }, () => ({ matchId, senderOwnerId: asha.id, body: 'x' })),
    });
    const results = await Promise.all([send(asha, matchId, 'one'), send(asha, matchId, 'two')]);
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 429]);
    assert.equal(results.find((r) => r.status === 429)!.body.error.code, 'MESSAGE_LIMIT');
    assert.equal((await send(ravi, matchId, 'ok')).status, 201);
    await prisma.message.updateMany({ data: { createdAt: new Date(Date.now() - 61_000) } });
    assert.equal((await send(asha, matchId, 'later')).status, 201);
  });

  test('pausing a pet keeps the chat open', async () => {
    const { asha, ravi, matchId } = await matched();
    await prisma.pet.update({ where: { id: ravi.petId }, data: { status: 'PAUSED' } });
    assert.deepEqual(await access(matchId, [asha, ravi]), [[200, 201], [200, 201]]);
  });

  test('a block, report or suspension closes the chat to both; unblocking brings the history back', async () => {
    const { asha, ravi, matchId } = await matched();
    await send(asha, matchId, 'before');
    const closed = [[404, 404], [404, 404]];
    await call(`/owners/${asha.id}/block`, undefined, { cookie: ravi.cookie, method: 'POST' });
    assert.deepEqual(await access(matchId, [asha, ravi]), closed);
    await call(`/owners/${asha.id}/block`, undefined, { cookie: ravi.cookie, method: 'DELETE' });
    assert.equal((await read(asha, matchId)).body.data[0].body, 'before');
    await call('/reports', { category: 'HARASSMENT', targetOwnerId: ravi.id }, { cookie: asha.cookie });
    assert.deepEqual(await access(matchId, [asha, ravi]), closed);
    await prisma.report.deleteMany();
    await prisma.user.update({ where: { id: ravi.id }, data: { status: 'SUSPENDED' } });
    assert.deepEqual(await access(matchId, [asha]), [[404, 404]]);
    assert.equal(await prisma.message.count(), 1, 'nothing was written while closed');
  });

  test('a message that arrives while the match is ending is refused', async () => {
    const { asha, matchId } = await matched();
    let sending: ReturnType<typeof send> | undefined;
    await prisma.$transaction(async (tx) => {
      await tx.match.update({ where: { id: matchId }, data: { status: 'ENDED' } });
      // Starts while the change is uncommitted, so only the row lock can stop it.
      sending = send(asha, matchId, 'too late');
      await sleep(500);
    });
    assert.equal((await sending!).status, 404);
    assert.equal(await prisma.message.count(), 0);
  });
});

describe('unmatch', () => {
  test('either owner ends the match for both, for good', async () => {
    const { asha, ravi, matchId } = await matched();
    await send(asha, matchId, 'bye');
    for (let i = 0; i < 2; i++) assert.equal((await unmatch(ravi, matchId)).status, 204);
    assert.deepEqual(await access(matchId, [asha, ravi]), [[404, 404], [404, 404]]);
    for (const person of [asha, ravi]) {
      assert.deepEqual((await call('/matches', undefined, { cookie: person.cookie })).body.data, []);
      assert.deepEqual((await call('/notifications', undefined, { cookie: person.cookie })).body.data, []);
    }
    const row = await prisma.match.findUniqueOrThrow({ where: { id: matchId } });
    assert.ok(row.status === 'ENDED' && row.endedAt);
    assert.equal(await prisma.message.count(), 1, 'messages are kept until a retention rule exists');
    assert.equal((await react(asha, 'like', ravi.petId)).body.data.matchId, null);
    assert.deepEqual(await asha.found(), [], 'the pet does not come round again');
  });

  test('it works for a hidden match and a restricted account, but not for outsiders', async () => {
    const { ids, asha, matchId } = await matched();
    const stranger = await viewer(ids, 'stranger@example.test');
    assert.equal((await unmatch(stranger, matchId)).status, 404);
    assert.equal((await unmatch(undefined, matchId)).status, 401);
    await prisma.pet.update({ where: { id: asha.petId }, data: { status: 'HIDDEN' } });
    await prisma.user.update({ where: { id: asha.id }, data: { status: 'RESTRICTED' } });
    assert.equal((await unmatch(asha, matchId)).status, 204);
    assert.equal((await prisma.match.findUniqueOrThrow({ where: { id: matchId } })).status, 'ENDED');
  });
});
