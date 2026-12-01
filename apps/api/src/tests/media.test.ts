import { MAX_PHOTOS_PER_PET } from '@pet/types';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { describe, test } from 'node:test';
import sharp from 'sharp';
import { prisma } from '../db';
import { adult, base, call, signedInOwner, uploadDir, useTestServer } from './helpers';

useTestServer();

const picture = (width = 40, height = 20) => sharp({ create: { width, height, channels: 3, background: '#a52' } });
const jpeg = () => picture().jpeg().toBuffer();

async function upload(path: string, cookie: string | undefined, body: Buffer, type = 'image/jpeg') {
  const res = await fetch(base + path, {
    method: 'POST',
    headers: { 'content-type': type, ...(cookie ? { cookie } : {}) },
    body: new Uint8Array(body),
  });
  const json = await res.json();
  return { status: res.status, body: json };
}

const download = (id: string, cookie?: string) => fetch(`${base}/media/${id}`, { headers: cookie ? { cookie } : {} });
const approve = (id: string) => prisma.media.update({ where: { id }, data: { moderationStatus: 'APPROVED' } });

async function ownerWithPet(email = 'owner@example.test') {
  const owner = await signedInOwner(email);
  const pet = await call('/pets', { species: 'DOG', name: 'Biscuit' }, { cookie: owner.cookie });
  const petId = pet.body.data.id as string;
  return { ...owner, petId, photos: `/pets/${petId}/media` };
}

describe('pet photos', () => {
  test('location and other metadata are stripped, rotation is applied, and the result is a pending JPEG', async () => {
    const { cookie, petId, photos } = await ownerWithPet();
    const original = await picture(40, 20)
      .jpeg()
      .withExif({ IFD0: { Copyright: 'private' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '9/1 58/1 0/1' } })
      .withMetadata({ orientation: 6 })
      .toBuffer();
    assert.ok((await sharp(original).metadata()).exif, 'the test image carries metadata to begin with');

    const res = await upload(photos, cookie, original);
    assert.equal(res.status, 201);
    assert.equal(res.body.data.moderationStatus, 'PENDING');

    const file = await download(res.body.data.id, cookie);
    assert.equal(file.status, 200);
    assert.equal(file.headers.get('content-type'), 'image/jpeg');
    assert.equal(file.headers.get('x-content-type-options'), 'nosniff');
    const meta = await sharp(Buffer.from(await file.arrayBuffer())).metadata();
    assert.equal(meta.format, 'jpeg');
    assert.equal(meta.exif, undefined);
    assert.deepEqual([meta.width, meta.height], [20, 40]);

    const pet = await call(`/pets/${petId}`, undefined, { cookie });
    assert.deepEqual(pet.body.data.photos, [{ id: res.body.data.id, moderationStatus: 'PENDING' }]);
  });

  test('PNG and WebP are accepted and large images are shrunk', async () => {
    const { cookie, photos } = await ownerWithPet();
    assert.equal((await upload(photos, cookie, await picture().png().toBuffer(), 'image/png')).status, 201);
    assert.equal((await upload(photos, cookie, await picture().webp().toBuffer(), 'image/webp')).status, 201);
    const big = await upload(photos, cookie, await picture(3000, 1000).jpeg().toBuffer());
    assert.deepEqual([big.body.data.width, big.body.data.height], [2048, 683]);
  });

  test('anything that is not a real image is refused and nothing is stored', async () => {
    const { cookie, photos } = await ownerWithPet();
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>');
    const gif = await picture().gif().toBuffer();
    const cases: [Buffer, string, number][] = [
      [Buffer.from('hello'), 'image/jpeg', 415],
      [svg, 'image/png', 415],
      [gif, 'image/jpeg', 415],
      [await jpeg(), 'text/plain', 415],
      [Buffer.from([0xff, 0xd8, 0xff, 0x00, 0x01, 0x02]), 'image/jpeg', 400],
      [Buffer.alloc(5 * 1024 * 1024 + 1), 'image/jpeg', 413],
    ];
    for (const [body, type, expected] of cases) {
      assert.equal((await upload(photos, cookie, body, type)).status, expected, `${type} ${body.length}`);
    }
    assert.equal(await prisma.media.count(), 0);
    assert.deepEqual(readdirSync(uploadDir), []);
  });

  test('the photo limit holds even when uploads arrive together', async () => {
    const { cookie, photos } = await ownerWithPet();
    const image = await jpeg();
    const results = await Promise.all(Array.from({ length: MAX_PHOTOS_PER_PET + 3 }, () => upload(photos, cookie, image)));
    assert.equal(results.filter((r) => r.status === 201).length, MAX_PHOTOS_PER_PET);
    assert.equal(results.filter((r) => r.status === 409).length, 3);
    assert.equal(readdirSync(uploadDir).length, MAX_PHOTOS_PER_PET, 'refused uploads leave no file behind');
  });

  test('only the owner can upload, read or delete a pet photo, even once approved', async () => {
    const asha = await ownerWithPet('asha@example.test');
    const ravi = await signedInOwner('ravi@example.test');
    assert.equal((await upload(asha.photos, ravi.cookie, await jpeg())).status, 404);
    assert.equal((await upload(asha.photos, undefined, await jpeg())).status, 401);
    const { id } = (await upload(asha.photos, asha.cookie, await jpeg())).body.data;
    await approve(id);
    await call('/me', { profileVisible: true }, { cookie: asha.cookie, method: 'PATCH' });
    assert.equal((await download(id, ravi.cookie)).status, 404);
    assert.equal((await download(id)).status, 401);
    assert.equal((await call(`/media/${id}`, undefined, { cookie: ravi.cookie, method: 'DELETE' })).status, 404);
    assert.equal(readdirSync(uploadDir).length, 1);

    assert.equal((await call(`/media/${id}`, undefined, { cookie: asha.cookie, method: 'DELETE' })).status, 204);
    assert.equal((await download(id, asha.cookie)).status, 404);
    assert.deepEqual(readdirSync(uploadDir), []);
  });

  test('photos of a deleted pet are no longer served', async () => {
    const { cookie, petId, photos } = await ownerWithPet();
    const { id } = (await upload(photos, cookie, await jpeg())).body.data;
    await call(`/pets/${petId}`, undefined, { cookie, method: 'DELETE' });
    assert.equal((await download(id, cookie)).status, 404);
    assert.equal((await upload(photos, cookie, await jpeg())).status, 404);
  });

  test('an unverified account cannot upload', async () => {
    const pending = await signedInOwner('pending@example.test', { verify: false });
    assert.equal((await upload('/me/avatar', pending.cookie, await jpeg())).status, 403);
  });
});

describe('owner avatar', () => {
  test('others see it only once approved, while the profile is shown and the account is active', async () => {
    const asha = await signedInOwner('asha@example.test');
    const ravi = await signedInOwner('ravi@example.test');
    const publicPath = `/owners/${asha.id}/public`;
    await call('/me', { profileVisible: true }, { cookie: asha.cookie, method: 'PATCH' });
    const { id } = (await upload('/me/avatar', asha.cookie, await jpeg())).body.data;

    let me = (await call('/me', undefined, { cookie: asha.cookie })).body.data;
    assert.deepEqual(me.avatar, { id, moderationStatus: 'PENDING' });
    assert.equal((await call(publicPath, undefined, { cookie: ravi.cookie })).body.data.avatarId, undefined);
    assert.equal((await download(id, ravi.cookie)).status, 404);

    await approve(id);
    assert.equal((await call(publicPath, undefined, { cookie: ravi.cookie })).body.data.avatarId, id);
    assert.equal((await download(id, ravi.cookie)).status, 200);
    me = (await call('/me', undefined, { cookie: asha.cookie })).body.data;
    assert.equal(me.publicPreview.avatarId, id);

    await call('/me', { profileVisible: false }, { cookie: asha.cookie, method: 'PATCH' });
    assert.equal((await download(id, ravi.cookie)).status, 404);
    await call('/me', { profileVisible: true }, { cookie: asha.cookie, method: 'PATCH' });
    await call('/me/deletion-request', { password: adult().password }, { cookie: asha.cookie });
    assert.equal((await download(id, ravi.cookie)).status, 404);
  });

  test('a new upload replaces a waiting one; the approved one stays public until the new one is approved', async () => {
    const asha = await signedInOwner('asha@example.test');
    const ravi = await signedInOwner('ravi@example.test');
    await call('/me', { profileVisible: true }, { cookie: asha.cookie, method: 'PATCH' });
    const newId = async () => (await upload('/me/avatar', asha.cookie, await jpeg())).body.data.id as string;

    const first = await newId();
    await approve(first);
    const second = await newId();
    const third = await newId();
    assert.equal(await prisma.media.count(), 2);
    assert.equal(readdirSync(uploadDir).length, 2);
    assert.equal((await download(second, asha.cookie)).status, 404);
    assert.equal((await download(first, ravi.cookie)).status, 200);

    await approve(third);
    assert.equal((await download(third, ravi.cookie)).status, 200);
    assert.equal((await download(first, ravi.cookie)).status, 404, 'a replaced avatar is no longer public');
  });
});
