import { discoverySearchSchema, DISTANCE_BANDS, RADIUS_CHOICES_KM } from '@pet/types';
import { Router } from 'express';
import { prisma } from '../../db';
import type { Prisma } from '../../generated/prisma/client';
import { parse, rateLimit } from '../../lib/http';
import { requireAuth } from '../auth/session';
import { cardSelect, toCard } from './card';
import { bandFor, metresBetween } from './distance';
import { discoverableBy, loadSearcher, requireActive } from './eligibility';

const PAGE_SIZE = 20;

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
    requireActive(req.user!);
    const input = parse(discoverySearchSchema, req.body);
    const { pet, locality } = await loadSearcher(req.user!, input.petId);

    const bands = await localitiesByBand(locality);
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
            // Pets already liked, passed or saved by this pet do not come round again.
            { reactionsReceived: { none: { actorPetId: input.petId } } },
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
