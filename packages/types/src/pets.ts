import { z } from 'zod';
import { clearableText, pastDate, requiredText } from './fields';

/**
 * Domestic species offered, and which optional fields fit each one. Provisional: not a claim that
 * every species is lawful in every Indian state, and to be reviewed by qualified advisors.
 */
export const SPECIES = {
  DOG: ['sizeClass', 'activityLevel'],
  CAT: ['sizeClass', 'activityLevel'],
  RABBIT: ['sizeClass', 'activityLevel'],
  BIRD: ['activityLevel'],
  SMALL_MAMMAL: ['activityLevel'],
  FISH: [],
  REPTILE: [],
} as const satisfies Record<string, readonly ('sizeClass' | 'activityLevel')[]>;
export type Species = keyof typeof SPECIES;

export const TEMPERAMENT_TAGS = ['CALM', 'PLAYFUL', 'SOCIAL', 'SHY', 'ENERGETIC', 'GENTLE', 'INDEPENDENT', 'CURIOUS'] as const;

// Abuse and storage limits, not product rules.
export const MAX_PETS_PER_OWNER = 20;
export const MAX_PHOTOS_PER_PET = 6;

/** Draft wording. Needs legal and veterinary review before launch; change the version when it changes. */
export const BREEDING_NOTICE = {
  version: '2026-12-01-draft',
  text: 'Breeding discovery is not available. Recording this intent does not approve your pet for breeding. A match is never veterinary or legal clearance: get a veterinary assessment and follow local law. Selling or trading animals is not allowed.',
} as const;

/** The species-dependent fields that were given a value but do not fit this species. */
export function fieldsNotForSpecies(species: string, input: { sizeClass?: unknown; activityLevel?: unknown }) {
  const allowed: readonly string[] = SPECIES[species as Species] ?? [];
  return (['sizeClass', 'activityLevel'] as const).filter((field) => input[field] != null && !allowed.includes(field));
}

const petFields = {
  name: requiredText(60),
  breedStatus: z.enum(['KNOWN', 'MIXED', 'UNKNOWN', 'NOT_APPLICABLE']).optional(),
  breed: clearableText(80),
  sex: z.enum(['FEMALE', 'MALE', 'UNKNOWN']).nullable().optional(),
  ageBand: z.enum(['BABY', 'YOUNG', 'ADULT', 'SENIOR']).nullable().optional(),
  dateOfBirth: pastDate.nullable().optional(),
  sizeClass: z.enum(['SMALL', 'MEDIUM', 'LARGE']).nullable().optional(),
  activityLevel: z.enum(['LOW', 'MODERATE', 'HIGH']).nullable().optional(),
  temperament: z
    .array(z.enum(TEMPERAMENT_TAGS))
    .max(5)
    .refine((tags) => new Set(tags).size === tags.length, 'Choose each trait once.')
    .optional(),
  bio: clearableText(500),
};

export const createPetSchema = z.strictObject({ species: z.enum(Object.keys(SPECIES) as [Species, ...Species[]]), ...petFields });

/** Species is fixed once the pet exists. */
export const updatePetSchema = z
  .strictObject({ ...petFields, name: petFields.name.optional(), status: z.enum(['ACTIVE', 'PAUSED', 'HIDDEN']).optional() })
  .refine((v) => Object.keys(v).length > 0, 'Send at least one field to change.');

/** Offering a pet for discovery needs the notice acknowledged. Turning it off never does. */
export const socialIntentSchema = z
  .strictObject({ discoveryEnabled: z.boolean(), acknowledgeDiscoveryNotice: z.literal(true).optional() })
  .refine((v) => !v.discoveryEnabled || v.acknowledgeDiscoveryNotice, {
    message: 'Confirm that you have read the notice.',
    path: ['acknowledgeDiscoveryNotice'],
  });
export const breedingIntentSchema = z.strictObject({ acknowledgeNotice: z.literal(true) });
