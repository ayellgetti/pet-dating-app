import { z } from 'zod';
import { requiredText } from './fields';
import { TEMPERAMENT_TAGS } from './pets';

/** Draft wording shown before a pet is offered for social discovery. Change the version when the text changes. */
export const DISCOVERY_NOTICE = {
  version: '2026-12-01-draft',
  text: 'Other owners with a pet in social discovery can see your pet and roughly how far away you are, as a range. Even if your area name is hidden, someone persistent could work out your area from these ranges. Your exact position is not used or collected.',
} as const;

/** Nearest first. Distance is only ever reported as one of these (doc 20, ADR-015). */
export const DISTANCE_BANDS = ['SAME_AREA', 'WITHIN_5_KM', 'FROM_5_TO_15_KM', 'FROM_15_TO_50_KM'] as const;
export type DistanceBand = (typeof DISTANCE_BANDS)[number];

export const RADIUS_CHOICES_KM = [5, 15, 50] as const;

const choices = <const T extends readonly [string, ...string[]]>(values: T) => z.array(z.enum(values)).max(values.length).optional();

/** An abuse limit on liking, per account in any 24 hours. Provisional. */
export const LIKES_PER_DAY = 100;

/** Like, pass or save another pet, as one of your own pets. Social only. */
export const reactionSchema = z.strictObject({ targetPetId: z.uuid() });

/** An abuse limit on chat, per account in any minute. Provisional. */
export const MESSAGES_PER_MINUTE = 30;

export const sendMessageSchema = z.strictObject({ body: requiredText(2000) });

/** Social discovery only. There is no breeding search. */
export const discoverySearchSchema = z.strictObject({
  petId: z.uuid(),
  radiusKm: z.literal(RADIUS_CHOICES_KM).default(50),
  ageBands: choices(['BABY', 'YOUNG', 'ADULT', 'SENIOR']),
  sizeClasses: choices(['SMALL', 'MEDIUM', 'LARGE']),
  activityLevels: choices(['LOW', 'MODERATE', 'HIGH']),
  /** Pets with any of these traits. */
  temperament: choices(TEMPERAMENT_TAGS),
  /** `meta.nextCursor` from the previous page. */
  cursor: z
    .string()
    .regex(/^[0-3]:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, 'This page link is not valid.')
    .optional(),
});
