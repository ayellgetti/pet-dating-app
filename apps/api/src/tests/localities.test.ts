import { LOCATION_CHANGES_PER_DAY } from '@pet/types';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { prisma } from '../db';
import { parseCsv } from '../features/localities/csv';
import { importLocalities } from '../features/localities/import';
import { call, signedInOwner, uploadDir, useTestServer } from './helpers';

useTestServer();

const place = (name: string, extra: Record<string, unknown> = {}) =>
  prisma.locality.create({
    data: { countryCode: 'IN', region: 'Maharashtra', city: 'Pune', name, latitude: 18.5601, longitude: 73.7801, source: 'test', ...extra },
  });
const choose = (cookie: string, localityId: string | null) => call('/me', { localityId }, { cookie, method: 'PATCH' });
const noCoordinates = (body: unknown) => assert.doesNotMatch(JSON.stringify(body), /latitude|longitude|18\.5601|73\.7801/);

describe('choosing a location', () => {
  test('the list needs sign-in, hides retired places and never sends coordinates', async () => {
    await place('Baner');
    await place('Pune', { isCityWide: true });
    await place('Gone', { active: false });
    assert.equal((await call('/localities')).status, 401);
    const { cookie } = await signedInOwner();
    const list = await call('/localities', undefined, { cookie });
    assert.deepEqual(list.body.data.map((p: { name: string }) => p.name), ['Pune', 'Baner'], 'whole city comes first');
    noCoordinates(list.body);
  });

  test('an owner sets and clears a place; others see it only when location display is on', async () => {
    const baner = await place('Baner');
    const city = await place('Pune', { isCityWide: true });
    const asha = await signedInOwner('asha@example.test');
    const ravi = await signedInOwner('ravi@example.test');
    await call('/me', { profileVisible: true }, { cookie: asha.cookie, method: 'PATCH' });

    const set = await choose(asha.cookie, baner.id);
    assert.equal(set.status, 200);
    assert.equal(set.body.data.localityId, baner.id);
    assert.deepEqual(set.body.data.location, { countryCode: 'IN', region: 'Maharashtra', city: 'Pune', locality: 'Baner' });
    noCoordinates(set.body);

    const view = () => call(`/owners/${asha.id}/public`, undefined, { cookie: ravi.cookie });
    assert.equal((await view()).body.data.city, undefined);
    await call('/me', { showLocation: true }, { cookie: asha.cookie, method: 'PATCH' });
    const shown = await view();
    assert.equal(shown.body.data.locality, 'Baner');
    noCoordinates(shown.body);

    assert.equal((await choose(asha.cookie, city.id)).body.data.location.locality, null);
    const cleared = await choose(asha.cookie, null);
    assert.equal(cleared.body.data.location, null);
    assert.equal((await view()).body.data.city, undefined);
  });

  test('unknown and retired places are refused and do not use up a change', async () => {
    const retired = await place('Gone', { active: false });
    const { cookie } = await signedInOwner();
    for (const id of [retired.id, '00000000-0000-0000-0000-000000000000']) {
      const res = await choose(cookie, id);
      assert.equal(res.status, 400);
      assert.equal(res.body.error.fields[0].path, 'localityId');
    }
    assert.equal(await prisma.locationChange.count(), 0);
  });

  test('changes are limited per day; repeating and clearing are free; the limit expires', async () => {
    const places = await Promise.all(['A', 'B', 'C', 'D'].map((n) => place(n)));
    const { cookie } = await signedInOwner();
    for (let i = 0; i < LOCATION_CHANGES_PER_DAY; i++) assert.equal((await choose(cookie, places[i]!.id)).status, 200);
    assert.equal((await choose(cookie, places[LOCATION_CHANGES_PER_DAY - 1]!.id)).status, 200, 'same place again');
    assert.equal((await choose(cookie, null)).status, 200, 'removing it');
    const blocked = await call('/me', { localityId: places[3]!.id, bio: 'also changed' }, { cookie, method: 'PATCH' });
    assert.equal(blocked.status, 429);
    assert.equal(blocked.body.error.code, 'LOCATION_CHANGE_LIMIT');
    const me = (await call('/me', undefined, { cookie })).body.data;
    assert.deepEqual([me.localityId, me.bio], [null, null], 'a refused change saves nothing');

    await prisma.locationChange.updateMany({ data: { createdAt: new Date(Date.now() - 25 * 3_600_000) } });
    assert.equal((await choose(cookie, places[3]!.id)).status, 200);
    assert.equal(await prisma.locationChange.count(), 1, 'expired entries are removed');
  });

  test('simultaneous changes cannot pass the limit', async () => {
    const places = await Promise.all(Array.from({ length: 6 }, (_, i) => place(`P${i}`)));
    const { cookie } = await signedInOwner();
    const results = await Promise.all(places.map((p) => choose(cookie, p.id)));
    assert.equal(results.filter((r) => r.status === 200).length, LOCATION_CHANGES_PER_DAY);
    assert.equal(await prisma.locationChange.count(), LOCATION_CHANGES_PER_DAY);
  });
});

describe('importing a locality list', () => {
  const header = 'city,zone,name,latitude,longitude,geonameid,source,source_modified,approve,review_note';
  const row = (name: string, approve: string, point = '18.56,73.78', city = 'Pune') =>
    `${city},core,${name},${point},1,GeoNames (CC BY 4.0),2024-01-06,${approve},`;
  const csv = (...rows: string[]) => [header, ...rows].join('\n');
  const names = async () => (await prisma.locality.findMany({ where: { active: true }, orderBy: { name: 'asc' } })).map((l) => l.name);

  test('quoted fields, doubled quotes and Windows line ends are read', () => {
    assert.deepEqual(parseCsv('﻿a,b\r\n"x, y","say ""hi"""\r\n\r\n1,'), [
      { a: 'x, y', b: 'say "hi"' },
      { a: '1', b: '' },
    ]);
    assert.throws(() => parseCsv('a\n"open'), /never closed/);
  });

  test('only approved rows are loaded; a second run updates; "no" switches a place off', async () => {
    const first = await importLocalities(prisma, csv(row('Baner', 'yes'), row('Aundh', ''), row('Camp', 'no'), row('Wakad', 'YES')));
    assert.deepEqual([first.added, first.notImported], [2, 2]);
    assert.deepEqual(await names(), ['Baner', 'Wakad']);
    const stored = await prisma.locality.findFirstOrThrow({ where: { name: 'Baner' } });
    assert.deepEqual([stored.region, stored.countryCode, stored.sourceRef], ['Maharashtra', 'IN', '1']);

    const second = await importLocalities(prisma, csv(row('Baner', 'yes', '18.57,73.79'), row('Wakad', 'no')));
    assert.deepEqual([second.added, second.updated, second.switchedOff], [0, 1, 1]);
    assert.deepEqual(await names(), ['Baner']);
    assert.equal(await prisma.locality.count(), 2);
  });

  test('one bad row means nothing is imported', async () => {
    for (const [bad, message] of [
      [row('Swapped', 'yes', '73.78,18.56'), /latitude and longitude/],
      [row('Blank', 'yes', ','), /latitude and longitude/],
      [row('Elsewhere', 'yes', '18.5,73.8', 'Delhi'), /not a launch city/],
      [row('Maybe', 'perhaps'), /approve must be/],
      [row('Baner', 'yes'), /listed twice/],
    ] as const) {
      await assert.rejects(importLocalities(prisma, csv(row('Baner', 'yes'), bad)), message);
    }
    await assert.rejects(importLocalities(prisma, 'name\nBaner'), /header row/);
    assert.equal(await prisma.locality.count(), 0);
  });

  test('the committed draft list reads cleanly, and loads nothing until rows are approved', async () => {
    const draft = readFileSync('../../docs/22-launch-localities-draft.csv', 'utf8');
    const rows = parseCsv(draft);
    const approved = rows.filter((r) => r.approve!.toLowerCase() === 'yes').length;
    assert.equal((await importLocalities(prisma, draft)).added, approved);
    await prisma.locality.deleteMany();
    const dev = await importLocalities(prisma, draft, { includeUnapproved: true });
    assert.equal(dev.added, rows.filter((r) => r.latitude && r.approve!.toLowerCase() !== 'no').length);
  });

  test('the command loads unapproved rows only in development', async () => {
    const file = join(uploadDir, 'list.csv');
    writeFileSync(file, csv(row('Aundh', '')));
    const run = async (nodeEnv: string) => {
      const child = spawn(process.execPath, ['--import', 'tsx', 'src/scripts/localities.ts', file, '--include-unapproved'], {
        env: { ...process.env, NODE_ENV: nodeEnv },
        timeout: 20_000,
      });
      return (await once(child, 'close'))[0];
    };
    assert.notEqual(await run('production'), 0);
    assert.equal(await prisma.locality.count(), 0);
    assert.equal(await run('development'), 0);
    assert.deepEqual(await names(), ['Aundh']);
  });
});
