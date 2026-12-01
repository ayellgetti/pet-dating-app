import { DISCOVERY_NOTICE } from '@pet/types';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '../generated/prisma/client';
import { prisma } from '../db';
import { call, signedInOwner } from './helpers';

// Latitude 0.009 degrees is about 1 km. Names give the distance from "home".
const SPOTS = { home: 18.5, km3: 18.527, km10: 18.59, km30: 18.77, km80: 19.22 };
export type Spot = keyof typeof SPOTS;

export async function places() {
  const entries = await Promise.all(
    Object.entries(SPOTS).map(async ([name, latitude]) => {
      const row = await prisma.locality.create({
        data: { countryCode: 'IN', region: 'Maharashtra', city: 'Pune', name, latitude, longitude: 73.8123, source: 'test' },
      });
      return [name, row.id] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<Spot, string>;
}

export const social = { intent: 'SOCIAL', discoveryEnabled: true, noticeVersion: DISCOVERY_NOTICE.version, ownerConsentAt: new Date() } as const;

/** Another owner with one discoverable dog, written straight to the database. */
export async function other(
  localityId: string | null,
  {
    pet = {},
    profile = {},
    status = 'ACTIVE',
    intent = social,
  }: {
    pet?: Partial<Prisma.PetCreateWithoutOwnerInput>;
    profile?: Partial<Prisma.OwnerProfileUncheckedCreateWithoutUserInput>;
    status?: Prisma.UserCreateInput['status'];
    intent?: Prisma.PetIntentCreateWithoutPetInput;
  } = {},
) {
  const user = await prisma.user.create({
    data: {
      email: `${randomUUID()}@example.test`,
      passwordHash: 'unused',
      dateOfBirth: new Date('1990-01-01'),
      adultConfirmedAt: new Date(),
      status,
      profile: { create: { displayName: 'Ravi', localityId, ...profile } },
      pets: { create: { name: 'Rex', species: 'DOG', status: 'ACTIVE', ...pet, intents: { create: intent } } },
    },
    include: { pets: true },
  });
  return { ownerId: user.id, petId: user.pets[0]!.id };
}

/** A signed-in owner at home with a dog offered for social discovery, using the real routes. */
export async function viewer(ids: Record<Spot, string>, email = 'viewer@example.test') {
  const owner = await signedInOwner(email);
  await call('/me', { localityId: ids.home }, { cookie: owner.cookie, method: 'PATCH' });
  const pet = await call('/pets', { species: 'DOG', name: 'Biscuit', temperament: ['CALM', 'PLAYFUL'] }, { cookie: owner.cookie });
  const petId = pet.body.data.id as string;
  await call(`/pets/${petId}`, { status: 'ACTIVE' }, { cookie: owner.cookie, method: 'PATCH' });
  const intent = { discoveryEnabled: true, acknowledgeDiscoveryNotice: true };
  assert.equal((await call(`/pets/${petId}/intents/SOCIAL`, intent, { cookie: owner.cookie, method: 'PUT' })).status, 200);
  const search = (extra: Record<string, unknown> = {}) => call('/discovery/search', { petId, ...extra }, { cookie: owner.cookie });
  const found = async (extra: Record<string, unknown> = {}) => (await search(extra)).body.data.map((c: { petId: string }) => c.petId);
  return { ...owner, petId, search, found };
}


export type Owner = Awaited<ReturnType<typeof viewer>>;
export type Action = 'like' | 'pass' | 'save';

export const react = (me: Owner, action: Action, targetPetId: string) =>
  call(`/pets/${me.petId}/${action}`, { targetPetId }, { cookie: me.cookie });
export async function pair(): Promise<{ ids: Record<Spot, string>; asha: Owner; ravi: Owner }> {
  const ids = await places();
  return { ids, asha: await viewer(ids, 'asha@example.test'), ravi: await viewer(ids, 'ravi@example.test') };
}

export async function matched() {
  const people = await pair();
  await react(people.asha, 'like', people.ravi.petId);
  const second = await react(people.ravi, 'like', people.asha.petId);
  return { ...people, matchId: second.body.data.matchId as string };
}
