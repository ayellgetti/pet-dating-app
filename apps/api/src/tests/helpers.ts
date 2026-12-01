import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import type { AddressInfo, Server } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, afterEach, beforeEach } from 'node:test';
import { createApp } from '../app';
import { prisma } from '../db';

// These tests empty tables, so refuse to run against anything but a test database.
if (!new URL(process.env.DATABASE_URL!).pathname.endsWith('_test')) {
  throw new Error('Refusing to run: DATABASE_URL must name a database ending in "_test".');
}
process.env.ENABLE_DEV_OUTBOX = 'true';
// Tests never reach a real mail server. Empty, not deleted, so a spawned server does not reload it from .env.
process.env.SMTP_HOST = '';
// Tests verify by email unless one switches this on, whatever the developer's .env says.
process.env.AUTO_VERIFY_EMAIL = '';
// Uploads from tests go to a throwaway folder, never the developer's uploads.
export const uploadDir = mkdtempSync(join(tmpdir(), 'pet-uploads-test-'));
process.env.UPLOAD_DIR = uploadDir;

export let base = '';
let server: Server | undefined;

export async function restartServer() {
  server?.close();
  server = createApp().listen(0);
  await once(server, 'listening');
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
}

/** Call once per test file: a clean database and a fresh app (so fresh rate limits) for every test. */
export function useTestServer() {
  beforeEach(async () => {
    await prisma.$executeRawUnsafe('TRUNCATE users, email_outbox, audit_logs, localities CASCADE');
    for (const file of readdirSync(uploadDir)) rmSync(join(uploadDir, file));
    await restartServer();
  });
  afterEach(() => {
    server?.close();
  });
  after(async () => {
    rmSync(uploadDir, { recursive: true, force: true });
    await prisma.$disconnect();
  });
}

export async function call(path: string, body?: unknown, opts: { cookie?: string; origin?: string; method?: string } = {}) {
  const res = await fetch(base + path, {
    method: opts.method ?? (body === undefined ? 'GET' : 'POST'),
    headers: {
      'content-type': 'application/json',
      ...(opts.cookie ? { cookie: opts.cookie } : {}),
      ...(opts.origin ? { origin: opts.origin } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, cookie: res.headers.get('set-cookie')?.split(';')[0] };
}

export const adult = (email = 'owner@example.test') => ({
  email,
  password: 'correct-horse-1',
  displayName: 'Asha',
  dateOfBirth: '1990-05-01',
  acceptTerms: true,
  acceptPrivacy: true,
  acceptCommunityRules: true,
});

export async function latestLinkToken(email: string) {
  const row = await prisma.emailOutbox.findFirstOrThrow({ where: { toEmail: email }, orderBy: { createdAt: 'desc' } });
  return row.body.match(/token=([\w-]+)/)?.[1] ?? '';
}

/** Registers, optionally verifies, and signs in. */
export async function signedInOwner(email = 'owner@example.test', { verify = true } = {}) {
  assert.equal((await call('/auth/register', adult(email))).status, 202);
  const password = adult().password;
  if (verify) assert.equal((await call('/auth/verify-email', { token: await latestLinkToken(email), password })).status, 200);
  const login = await call('/auth/login', { email, password });
  assert.equal(login.status, 200);
  return { cookie: login.cookie!, id: login.body.data.id as string };
}
