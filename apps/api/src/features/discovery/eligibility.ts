import { DISCOVERY_NOTICE } from '@pet/types';
import { prisma } from '../../db';
import type { Prisma } from '../../generated/prisma/client';
import { HttpError, notFound } from '../../lib/http';
import type { SessionUser } from '../auth/session';

/** Offered by its owner for social discovery, having seen the current notice. */
const offered = {
  deletedAt: null,
  status: 'ACTIVE',
  intents: { some: { intent: 'SOCIAL', discoveryEnabled: true, noticeVersion: DISCOVERY_NOTICE.version } },
} satisfies Prisma.PetWhereInput;

/**
 * Another account the viewer may still deal with: active, no block in either direction, and no report
 * in either direction. Discovery, matches and public profiles use this, so they cannot disagree.
 */
export const reachableBy = (viewerId: string) =>
  ({
    status: 'ACTIVE',
    blocksMade: { none: { blockedId: viewerId } },
    blocksReceived: { none: { blockerId: viewerId } },
    reportsMade: { none: { targetOwnerId: viewerId } },
    reportsReceived: { none: { reporterId: viewerId } },
  }) satisfies Prisma.UserWhereInput;

/**
 * Another owner's pet that this viewer may discover. Every discovery surface, photos included,
 * must go through here so that the exclusions cannot differ between them.
 */
export const discoverableBy = (viewerId: string): Prisma.PetWhereInput => ({
  ...offered,
  ownerId: { not: viewerId },
  owner: reachableBy(viewerId),
});

/** Matches this owner may see. A hidden or deleted pet on either side removes the match from both. */
export function visibleMatches(viewerId: string): Prisma.MatchWhereInput {
  const shown = { deletedAt: null, status: { not: 'HIDDEN' } } satisfies Prisma.PetWhereInput;
  return {
    status: 'ACTIVE',
    intent: 'SOCIAL',
    petA: shown,
    petB: shown,
    OR: [
      { ownerAId: viewerId, ownerB: reachableBy(viewerId) },
      { ownerBId: viewerId, ownerA: reachableBy(viewerId) },
    ],
  };
}

export function requireActive(user: SessionUser) {
  if (user.status !== 'ACTIVE') {
    throw new HttpError(403, 'VERIFICATION_REQUIRED', 'Only verified, active accounts can use discovery.');
  }
}

/**
 * The checks to pass before looking at or deciding on other pets: nobody browses without being visible,
 * and distance needs a location.
 */
export async function loadSearcher(user: SessionUser, petId: string) {
  requireActive(user);
  const own = { id: petId, ownerId: user.id, deletedAt: null };
  if (!(await prisma.pet.findFirst({ where: own, select: { id: true } }))) throw notFound();
  const pet = await prisma.pet.findFirst({ where: { ...offered, ...own }, select: { id: true, species: true, temperament: true } });
  if (!pet) {
    throw new HttpError(409, 'PET_NOT_DISCOVERABLE', 'Set this pet to active and offer it for social discovery first.');
  }
  const profile = await prisma.ownerProfile.findUniqueOrThrow({ where: { userId: user.id }, include: { locality: true } });
  if (!profile.locality) throw new HttpError(409, 'LOCATION_REQUIRED', 'Choose your location on your profile first.');
  return { pet, locality: profile.locality };
}
