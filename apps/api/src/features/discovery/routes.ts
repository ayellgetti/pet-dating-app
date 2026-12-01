import { discoverySearchSchema, DISTANCE_BANDS, RADIUS_CHOICES_KM } from '@pet/types';
import { Router } from 'express';
import { prisma } from '../../db';
import type { Prisma } from '../../generated/prisma/client';
import { HttpError, notFound, parse, rateLimit } from '../../lib/http';
import { requireAuth } from '../auth/session';
import { bandFor, metresBetween } from './distance';
import { discoverableBy, ownOfferedPet } from './eligibility';

const PAGE_SIZE = 20;

const cardSelect = {
  id: true,
  name: true,
  species: true,
  breedStatus: true,
  breed: true,
  sex: true,
  ageBand: true,
  sizeClass: true,
  activityLevel: true,
  temperament: true,
  bio: true,
  media: { where: { moderationStatus: 'APPROVED' }, orderBy: { createdAt: 'asc' }, select: { id: true } },
  owner: {
    select: {
      id: true,
      profile: { select: { displayName: true, profileVisible: true, showLocation: true, locality: true } },
    },
  },
} satisfies Prisma.PetSelect;

/** What another owner sees of a pet. Fields are listed one by one, so new columns stay private. */
function toCard(pet: Prisma.PetGetPayload<{ select: typeof cardSelect }>, band: number, ownTraits: string[]) {
  const { id, media, owner, ...details } = pet;
  const { displayName, profileVisible, showLocation, locality } = owner.profile!;
  return {
    petId: id,
    intent: 'SOCIAL' as const,
    ...details,
    photoIds: media.map((m) => m.id),
    sharedTraits: details.temperament.filter((trait) => ownTraits.includes(trait)),
    distanceBand: DISTANCE_BANDS[band]!,
    // The location setting is about the profile, so a hidden profile keeps the place hidden too.
    place: profileVisible && showLocation && locality ? { city: locality.city, locality: locality.isCityWide ? null : locality.name } : null,
    owner: { id: owner.id, displayName: profileVisible ? displayName : null },
  };
}

/** Locality ids for each band, as seen from one locality. */
async function localitiesByBand(from: { id: string; latitude: number; longitude: number }) {
  // shortcut: reads every locality per search, which suits a few hundred; precompute pairs well beyond that.
  const all = await prisma.locality.findMany({ select: { id: true, latitude: true, longitude: true } });
  const bands: string[][] = DISTANCE_BANDS.map(() => []);
  for (const place of all) {
    const band = bandFor(metresBetween(from, place), place.id === from.id);
    if (band !== null) bands[band]!.push(place.id);
  }
  return bands;
}

export function createDiscoveryRouter() {
  const router = Router();
  const searchLimit = rateLimit(60, 60_000);

  // Ordering, version 1: nearest band first, then by pet id, which favours nobody and reveals no finer distance.
  router.post('/discovery/search', searchLimit, requireAuth, async (req, res) => {
    const viewerId = req.user!.id;
    if (req.user!.status !== 'ACTIVE') {
      throw new HttpError(403, 'VERIFICATION_REQUIRED', 'Only verified, active accounts can use discovery.');
    }
    const input = parse(discoverySearchSchema, req.body);

    const own = await prisma.pet.findFirst({ where: { id: input.petId, ownerId: viewerId, deletedAt: null }, select: { id: true } });
    if (!own) throw notFound();
    const pet = await prisma.pet.findFirst({ where: ownOfferedPet(own.id, viewerId), select: { species: true, temperament: true } });
    if (!pet) {
      throw new HttpError(409, 'PET_NOT_DISCOVERABLE', 'Set this pet to active and offer it for social discovery first.');
    }
    const profile = await prisma.ownerProfile.findUniqueOrThrow({ where: { userId: viewerId }, include: { locality: true } });
    if (!profile.locality) throw new HttpError(409, 'LOCATION_REQUIRED', 'Choose your location on your profile first.');

    const bands = await localitiesByBand(profile.locality);
    // Each radius choice ends at one band: 5 km at the first after "same area", and so on.
    const lastBand = RADIUS_CHOICES_KM.indexOf(input.radiusKm) + 1;
    const [startBand, afterId] = input.cursor ? [Number(input.cursor.split(':')[0]), input.cursor.split(':')[1]!] : [0, undefined];

    const cards: ReturnType<typeof toCard>[] = [];
    const cursors: string[] = [];
    for (let band = startBand; band <= lastBand && cards.length <= PAGE_SIZE; band++) {
      if (!bands[band]!.length) continue;
      const found = await prisma.pet.findMany({
        where: {
          AND: [
            discoverableBy(viewerId),
            { owner: { profile: { localityId: { in: bands[band]! } } } },
            // Same species only until owners can say which others they welcome.
            { species: pet.species },
            band === startBand && afterId ? { id: { gt: afterId } } : {},
            input.ageBands?.length ? { ageBand: { in: input.ageBands } } : {},
            input.sizeClasses?.length ? { sizeClass: { in: input.sizeClasses } } : {},
            input.activityLevels?.length ? { activityLevel: { in: input.activityLevels } } : {},
            input.temperament?.length ? { temperament: { hasSome: input.temperament } } : {},
          ],
        },
        orderBy: { id: 'asc' },
        take: PAGE_SIZE + 1 - cards.length,
        select: cardSelect,
      });
      for (const match of found) {
        cards.push(toCard(match, band, pet.temperament));
        cursors.push(`${band}:${match.id}`);
      }
    }
    const more = cards.length > PAGE_SIZE;
    res.json({ data: cards.slice(0, PAGE_SIZE), meta: { nextCursor: more ? cursors[PAGE_SIZE - 1]! : null } });
  });

  return router;
}
