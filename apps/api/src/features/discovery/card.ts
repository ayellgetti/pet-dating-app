import { DISTANCE_BANDS } from '@pet/types';
import type { Prisma } from '../../generated/prisma/client';
import { bandFor, metresBetween } from './distance';

export const cardSelect = {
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

type Point = { id: string; latitude: number; longitude: number };

/** The distance band index between two chosen places, or null when unknown or too far to show. */
export const bandBetween = (from: Point | null | undefined, to: Point | null | undefined) =>
  from && to ? bandFor(metresBetween(from, to), from.id === to.id) : null;

/** What another owner sees of a pet. Fields are listed one by one, so new columns stay private. */
export function toCard(pet: Prisma.PetGetPayload<{ select: typeof cardSelect }>, band: number | null, ownTraits: string[]) {
  const { id, media, owner, ...details } = pet;
  const { displayName, profileVisible, showLocation, locality } = owner.profile!;
  return {
    petId: id,
    intent: 'SOCIAL' as const,
    ...details,
    photoIds: media.map((m) => m.id),
    sharedTraits: details.temperament.filter((trait) => ownTraits.includes(trait)),
    distanceBand: band === null ? null : DISTANCE_BANDS[band]!,
    // The location setting is about the profile, so a hidden profile keeps the place hidden too.
    place: profileVisible && showLocation && locality ? { city: locality.city, locality: locality.isCityWide ? null : locality.name } : null,
    owner: { id: owner.id, displayName: profileVisible ? displayName : null },
  };
}
