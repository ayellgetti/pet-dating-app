// Demo owners for trying the app on a developer's machine: `pnpm --filter @pet/api demo`.
// The accounts and what each one shows are listed in docs/23-demo-accounts.md.
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import type { AddressInfo, Server } from 'node:net';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { createApp } from '../../app';
import { prisma } from '../../db';
import { audit } from '../audit/audit';
import { importLocalities } from '../localities/import';

/** One password for every demo account. Public, so these accounts may only exist on a developer's machine. */
export const DEMO_PASSWORD = 'paw-demo-2026';
export const DEMO_STAFF = { email: 'demo.staff@example.test', name: 'Demo staff' };

const owner = (n: number, name: string, area: string, petName: string, ageBand: string, sizeClass: string, activityLevel: string, temperament: string[], coat: string, back: string) => ({
  email: `demo${String(n).padStart(2, '0')}@example.test`,
  name,
  area,
  pet: { name: petName, species: 'DOG', breedStatus: 'MIXED', ageBand, sizeClass, activityLevel, temperament, bio: `${petName} would like company for walks.` },
  coat,
  back,
});

/** All in Mumbai with a dog, so every one of them can find every other. */
export const DEMO_OWNERS = [
  owner(1, 'Asha', 'Bandra', 'Bruno', 'ADULT', 'LARGE', 'HIGH', ['PLAYFUL', 'SOCIAL'], '#8a5a34', '#f6c9d8'),
  owner(2, 'Rohan', 'Khar', 'Coco', 'YOUNG', 'MEDIUM', 'HIGH', ['PLAYFUL', 'ENERGETIC'], '#5b3a29', '#bfe3df'),
  owner(3, 'Meera', 'Santacruz', 'Laddoo', 'ADULT', 'SMALL', 'MODERATE', ['GENTLE', 'SOCIAL'], '#d9a35c', '#ffe2ad'),
  owner(4, 'Kabir', 'Juhu', 'Simba', 'ADULT', 'LARGE', 'MODERATE', ['CALM', 'GENTLE'], '#c98a3d', '#cdd9f6'),
  owner(5, 'Priya', 'Mahim', 'Momo', 'YOUNG', 'SMALL', 'HIGH', ['CURIOUS', 'PLAYFUL'], '#6f6a66', '#fde0c8'),
  owner(6, 'Arjun', 'Vile Parle', 'Rocky', 'SENIOR', 'MEDIUM', 'LOW', ['CALM', 'INDEPENDENT'], '#3f3a37', '#d5ecc2'),
  owner(7, 'Neha', 'Dadar', 'Biscuit', 'BABY', 'SMALL', 'HIGH', ['PLAYFUL', 'CURIOUS'], '#e0b27a', '#e6d4f5'),
  owner(8, 'Vikram', 'Andheri', 'Sheru', 'ADULT', 'LARGE', 'HIGH', ['ENERGETIC', 'SOCIAL'], '#a4632f', '#bfe0f2'),
  owner(9, 'Sana', 'Matunga', 'Pepper', 'YOUNG', 'MEDIUM', 'MODERATE', ['SHY', 'GENTLE'], '#2f2b2a', '#f9d5a7'),
  owner(10, 'Dev', 'Worli', 'Oreo', 'ADULT', 'MEDIUM', 'MODERATE', ['SOCIAL', 'CALM'], '#4a403c', '#f4c2c2'),
  owner(11, 'Isha', 'Powai', 'Ginger', 'ADULT', 'SMALL', 'LOW', ['CALM', 'SHY'], '#c56b2c', '#c8ead9'),
  owner(12, 'Farhan', 'Kurla', 'Tiger', 'YOUNG', 'LARGE', 'HIGH', ['ENERGETIC', 'PLAYFUL'], '#b57a45', '#d9d6f7'),
];

/** Who has liked whom, by position above. Two likes make a match. */
const LIKES: [from: number, to: number][] = [
  [0, 1], [1, 0], // Asha and Rohan
  [2, 0], [0, 2], // Meera and Asha
  [3, 0], [4, 0], [5, 0], // waiting for Asha to decide
  [6, 7], [7, 6],
  [8, 9], [9, 8],
];

const CHATS: [from: number, to: number, body: string][] = [
  [1, 0, 'Hi! Coco loves a long walk. Would Bruno like to join us?'],
  [0, 1, 'He would. Evenings work best for us.'],
  [1, 0, 'Great, Saturday evening at the park?'],
  [2, 0, 'Hello from Laddoo! Shall we plan a short playdate?'],
  [8, 9, 'Pepper is a bit shy at first. Is Oreo gentle?'],
];

/** A simple drawn dog, so no photo of anyone's animal is needed. */
const drawing = (coat: string, back: string) =>
  sharp(
    Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200"><rect width="900" height="1200" fill="${back}"/>
<g fill="${coat}"><ellipse cx="215" cy="560" rx="105" ry="225" transform="rotate(22 215 560)"/><ellipse cx="685" cy="560" rx="105" ry="225" transform="rotate(-22 685 560)"/><circle cx="450" cy="570" r="270"/></g>
<ellipse cx="450" cy="690" rx="155" ry="120" fill="#fff4e6"/><g fill="#1e1e2a"><circle cx="355" cy="510" r="30"/><circle cx="545" cy="510" r="30"/><ellipse cx="450" cy="645" rx="55" ry="38"/></g></svg>`),
  )
    .jpeg()
    .toBuffer();

/** Days ago that each demo owner joined: uneven, as real sign-ups are, and before the matches below. */
const JOINED = [27, 25, 24, 20, 20, 17, 13, 12, 9, 6, 6, 3];

/** Everything above happened a moment ago. Moves it back over the last weeks, so the dashboard has a history to show. */
async function spreadOverTime(owners: { id: string }[]) {
  const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);
  await prisma.$transaction(async (tx) => {
    for (const [index, { id }] of owners.entries()) {
      const joined = daysAgo(JOINED[index]!);
      await tx.user.update({ where: { id }, data: { createdAt: joined } });
      await tx.pet.updateMany({ where: { ownerId: id }, data: { createdAt: joined } });
    }
    await tx.user.updateMany({ where: { email: DEMO_STAFF.email }, data: { createdAt: daysAgo(28) } });
    const matches = await tx.match.findMany({ orderBy: { createdAt: 'asc' }, select: { id: true } });
    for (const [index, { id }] of matches.entries()) {
      const made = daysAgo([11, 8, 5, 2][index % 4]!);
      await tx.match.update({ where: { id }, data: { createdAt: made } });
      const messages = await tx.message.findMany({ where: { matchId: id }, orderBy: { createdAt: 'asc' }, select: { id: true } });
      // Each message follows the one before by a few hours.
      for (const [position, message] of messages.entries()) {
        await tx.message.update({ where: { id: message.id }, data: { createdAt: new Date(made.getTime() + (position + 1) * 3 * 3_600_000) } });
      }
    }
  });
}

function assertLocalDevelopment() {
  if (process.env.NODE_ENV !== 'development') throw new Error('Demo data works only with NODE_ENV=development.');
  const host = new URL(process.env.DATABASE_URL ?? '').hostname;
  // `postgres` is the database's name inside this project's Docker Compose.
  if (!['localhost', '127.0.0.1', 'postgres'].includes(host)) throw new Error('Demo data loads only into a database on this machine.');
}

/**
 * Loads the demo owners through the API itself, so every rule that applies to a real owner applies to them.
 * shortcut: a run that stops half way is not resumed; reset the development database and run it again.
 */
export async function seedDemo(): Promise<'loaded' | 'exists'> {
  assertLocalDevelopment();
  const emails = [...DEMO_OWNERS.map((o) => o.email), DEMO_STAFF.email];
  if (await prisma.user.count({ where: { email: { in: emails } } })) return 'exists';
  if (!(await prisma.locality.count({ where: { active: true } }))) {
    const draft = fileURLToPath(new URL('../../../../../docs/22-launch-localities-draft.csv', import.meta.url));
    await importLocalities(prisma, readFileSync(draft, 'utf8'), { includeUnapproved: true });
  }

  const saved = { AUTO_VERIFY_EMAIL: process.env.AUTO_VERIFY_EMAIL, SMTP_HOST: process.env.SMTP_HOST };
  // The demo addresses cannot receive email.
  process.env.AUTO_VERIFY_EMAIL = 'true';
  process.env.SMTP_HOST = '';
  const servers: Server[] = [];

  /** Signs up and signs in, each on an app of its own, so one run does not hit the per-address limits. */
  async function signUp(email: string, displayName: string) {
    const server = createApp().listen(0, '127.0.0.1');
    servers.push(server);
    await once(server, 'listening');
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
    let cookie = '';
    async function send(method: string, path: string, body?: object | Buffer) {
      const image = Buffer.isBuffer(body);
      const res = await fetch(base + path, {
        method,
        headers: { 'content-type': image ? 'image/jpeg' : 'application/json', cookie },
        body: image ? new Uint8Array(body) : body && JSON.stringify(body),
      });
      const answer = await res.json().catch(() => null);
      if (!res.ok) throw new Error(`${method} ${path} failed (${res.status}): ${answer?.error?.message}`);
      cookie = res.headers.get('set-cookie')?.split(';')[0] ?? cookie;
      return answer?.data;
    }
    const accept = { acceptTerms: true, acceptPrivacy: true, acceptCommunityRules: true };
    await send('POST', '/auth/register', { email, password: DEMO_PASSWORD, displayName, dateOfBirth: '1992-04-12', ...accept });
    const me = await send('POST', '/auth/login', { email, password: DEMO_PASSWORD });
    return { id: me.id as string, send };
  }

  try {
    const staff = await signUp(DEMO_STAFF.email, DEMO_STAFF.name);
    await prisma.$transaction(async (tx) => {
      for (const role of ['MODERATOR', 'ADMIN'] as const) {
        await tx.roleAssignment.create({ data: { userId: staff.id, role } });
        await audit(tx, { actorId: null, action: 'role.grant', targetType: 'user', targetId: staff.id, metadata: { role } });
      }
    });

    const owners = [];
    for (const demo of DEMO_OWNERS) {
      const account = await signUp(demo.email, demo.name);
      const place = await prisma.locality.findFirstOrThrow({ where: { city: 'Mumbai', name: demo.area, active: true } });
      await account.send('PATCH', '/me', { localityId: place.id, profileVisible: true, showLocation: true, bio: `${demo.name} and ${demo.pet.name}, from ${demo.area}.` });
      const pet = await account.send('POST', '/pets', demo.pet);
      // A new pet starts hidden.
      await account.send('PATCH', `/pets/${pet.id}`, { status: 'ACTIVE' });
      await account.send('PUT', `/pets/${pet.id}/intents/SOCIAL`, { discoveryEnabled: true, acknowledgeDiscoveryNotice: true });
      const photo = await account.send('POST', `/pets/${pet.id}/media`, await drawing(demo.coat, demo.back));
      await staff.send('POST', `/admin/media/${photo.id}/decision`, { decision: 'APPROVED' });
      owners.push({ ...account, petId: pet.id as string, placeId: place.id });
    }

    const matches = new Map<string, string>();
    const between = (a: number, b: number) => [a, b].sort((x, y) => x - y).join('-');
    for (const [from, to] of LIKES) {
      const { matchId } = await owners[from]!.send('POST', `/pets/${owners[from]!.petId}/like`, { targetPetId: owners[to]!.petId });
      if (matchId) matches.set(between(from, to), matchId);
    }
    for (const [from, to, body] of CHATS) await owners[from]!.send('POST', `/matches/${matches.get(between(from, to))}/messages`, { body });

    // Meera proposes a meetup, which waits for Asha's answer.
    await owners[2]!.send('POST', `/matches/${matches.get(between(0, 2))}/meetups`, {
      startsAt: new Date(Date.now() + 5 * 86_400_000).toISOString(),
      localityId: owners[2]!.placeId,
      placeType: 'PUBLIC_PARK',
      acknowledgeSafety: true,
    });
    await spreadOverTime(owners);
    return 'loaded';
  } finally {
    for (const server of servers) server.close();
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}
