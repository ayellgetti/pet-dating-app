import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { prisma } from '../db';
import { adult, call, signedInOwner, useTestServer } from './helpers';

useTestServer();

const patch = (cookie: string | undefined, body: unknown) => call('/me', body, { cookie, method: 'PATCH' });
const view = (cookie: string | undefined, id: string) => call(`/owners/${id}/public`, undefined, { cookie });

async function twoOwners() {
  return { asha: await signedInOwner('asha@example.test'), ravi: await signedInOwner('ravi@example.test') };
}

describe('own profile', () => {
  test('a new account is private and opted out of marketing', async () => {
    const { asha, ravi } = await twoOwners();
    const me = (await call('/me', undefined, { cookie: asha.cookie })).body.data;
    assert.equal(me.profileVisible, false);
    assert.equal(me.showLocation, false);
    assert.equal(me.marketingEmails, false);
    assert.equal(me.visibleToOthers, false);
    assert.equal((await view(ravi.cookie, asha.id)).status, 404);
  });

  test('an owner edits their profile; text is trimmed and blank clears a field', async () => {
    const { cookie } = await signedInOwner();
    const res = await patch(cookie, { displayName: '  Asha K ', bio: 'Two beagles.', notifyMessages: false });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.displayName, 'Asha K');
    assert.equal(res.body.data.notifyMessages, false);
    const cleared = await patch(cookie, { bio: '   ' });
    assert.equal(cleared.body.data.bio, null);
    assert.equal(cleared.body.data.displayName, 'Asha K', 'fields that were not sent stay as they were');
  });

  test('bad values and fields the client may not set are rejected', async () => {
    const { cookie } = await signedInOwner();
    for (const body of [
      {},
      { displayName: '' },
      { displayName: null },
      { bio: 'x'.repeat(501) },
      { bio: 'a\u0000b' },
      { cityOrArea: 'Kochi' },
      { localityId: 'Kochi' },
      { preferredLanguage: 'english' },
      { profileVisible: 'yes' },
      { status: 'ACTIVE' },
      { email: 'other@example.test' },
      { userId: '00000000-0000-0000-0000-000000000000' },
    ]) {
      assert.equal((await patch(cookie, body)).status, 400, JSON.stringify(body));
    }
  });

  test('editing needs a signed-in, verified account', async () => {
    assert.equal((await patch(undefined, { bio: 'hi' })).status, 401);
    const pending = await signedInOwner('pending@example.test', { verify: false });
    assert.equal((await patch(pending.cookie, { profileVisible: true })).status, 403);

    const owner = await signedInOwner();
    for (const [status, expected] of [['RESTRICTED', 200], ['DELETION_REQUESTED', 403], ['SUSPENDED', 401]] as const) {
      await prisma.user.update({ where: { id: owner.id }, data: { status } });
      assert.equal((await patch(owner.cookie, { bio: status })).status, expected, status);
    }
  });

  test('an edit changes only the signed-in owner', async () => {
    const { asha, ravi } = await twoOwners();
    await patch(ravi.cookie, { bio: 'Ravi only' });
    assert.equal((await call('/me', undefined, { cookie: asha.cookie })).body.data.bio, null);
  });

  test('turning public display and marketing on and off is recorded as consent', async () => {
    const { cookie, id } = await signedInOwner();
    await patch(cookie, { marketingEmails: true, profileVisible: true });
    await patch(cookie, { marketingEmails: true, bio: 'no consent change' });
    await patch(cookie, { marketingEmails: false });
    const rows = await prisma.consent.findMany({
      where: { userId: id, type: { in: ['MARKETING', 'PUBLIC_PROFILE', 'PUBLIC_LOCATION'] } },
      orderBy: { createdAt: 'asc' },
    });
    assert.deepEqual(
      rows.map((r) => `${r.type}:${r.granted}`).sort(),
      ['MARKETING:false', 'MARKETING:true', 'PUBLIC_PROFILE:true'],
    );
  });
});

describe('public profile', () => {
  test('exposes only the approved fields, and location only when opted in', async () => {
    const { asha, ravi } = await twoOwners();
    const place = await prisma.locality.create({
      data: { countryCode: 'IN', region: 'Maharashtra', city: 'Pune', name: 'Baner', latitude: 18.56, longitude: 73.78, source: 'test' },
    });
    await patch(asha.cookie, { bio: 'Two beagles.', localityId: place.id, profileVisible: true });

    const hiddenLocation = await view(ravi.cookie, asha.id);
    assert.equal(hiddenLocation.status, 200);
    assert.deepEqual(hiddenLocation.body.data, { id: asha.id, displayName: 'Asha', bio: 'Two beagles.' });

    const mine = await patch(asha.cookie, { showLocation: true });
    const shown = await view(ravi.cookie, asha.id);
    assert.deepEqual(shown.body.data, {
      id: asha.id,
      displayName: 'Asha',
      bio: 'Two beagles.',
      countryCode: 'IN',
      region: 'Maharashtra',
      city: 'Pune',
      locality: 'Baner',
    });
    assert.deepEqual(mine.body.data.publicPreview, shown.body.data, 'the preview is exactly what others see');
    assert.equal(mine.body.data.visibleToOthers, true);
    const text = JSON.stringify(shown.body);
    assert.ok(!text.includes(adult().dateOfBirth) && !text.includes('asha@'));
  });

  test('only active owners are shown', async () => {
    const { asha, ravi } = await twoOwners();
    await patch(asha.cookie, { profileVisible: true });
    for (const status of ['PENDING_VERIFICATION', 'RESTRICTED', 'SUSPENDED', 'DELETION_REQUESTED', 'DELETED'] as const) {
      await prisma.user.update({ where: { id: asha.id }, data: { status } });
      assert.equal((await view(ravi.cookie, asha.id)).status, 404, status);
    }
  });

  test('only signed-in, active owners can look, and unknown ids are not found', async () => {
    const { asha, ravi } = await twoOwners();
    await patch(asha.cookie, { profileVisible: true });
    assert.equal((await view(undefined, asha.id)).status, 401);
    const pending = await signedInOwner('pending@example.test', { verify: false });
    assert.equal((await view(pending.cookie, asha.id)).status, 403);
    assert.equal((await view(ravi.cookie, 'not-a-uuid')).status, 404);
    assert.equal((await view(ravi.cookie, '00000000-0000-0000-0000-000000000000')).status, 404);
  });
});

describe('account deletion request', () => {
  const request = (cookie: string | undefined, password: string) => call('/me/deletion-request', { password }, { cookie });

  test('needs the password again', async () => {
    const { cookie, id } = await signedInOwner();
    assert.equal((await request(undefined, adult().password)).status, 401);
    assert.equal((await request(cookie, 'wrong-password')).status, 403);
    assert.equal((await prisma.user.findUniqueOrThrow({ where: { id } })).status, 'ACTIVE');
  });

  test('records the request, hides the profile, keeps the data, and can be repeated safely', async () => {
    const { asha, ravi } = await twoOwners();
    await patch(asha.cookie, { profileVisible: true });
    const first = await request(asha.cookie, adult().password);
    assert.equal(first.status, 200);
    assert.equal(first.body.data.status, 'DELETION_REQUESTED');
    assert.ok(first.body.data.deletionRequestedAt);
    assert.equal((await view(ravi.cookie, asha.id)).status, 404);
    const second = await request(asha.cookie, adult().password);
    assert.equal(second.body.data.deletionRequestedAt, first.body.data.deletionRequestedAt);

    const login = await call('/auth/login', { email: 'asha@example.test', password: adult().password });
    assert.equal(login.body.data.status, 'DELETION_REQUESTED');
  });

  test('an unverified account can also ask to be deleted', async () => {
    const { cookie } = await signedInOwner('pending@example.test', { verify: false });
    assert.equal((await request(cookie, adult().password)).status, 200);
  });
});
