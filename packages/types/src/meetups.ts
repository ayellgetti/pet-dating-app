import { z } from 'zod';

/** Public kinds of place only. There is no free-text place, so a home address cannot be proposed. */
export const PLACE_TYPES = ['PUBLIC_PARK', 'DOG_PARK', 'OPEN_GROUND', 'PET_FRIENDLY_CAFE', 'PET_STORE'] as const;

/** Draft wording shown before anyone proposes or accepts. Change the version when it changes. */
export const SAFETY_CHECKLIST = {
  version: '2026-12-01-draft',
  items: [
    'Meet in a public place, in daylight where possible.',
    'Tell someone you trust where you are going and when.',
    'Do not share your home address or travel together to a first meeting.',
    'Keep pets leashed or contained until both are comfortable, and leave if either is distressed.',
    'Check vaccinations with each other, and stay away if a pet is unwell.',
  ],
} as const;

export const MEETUP_MAX_DAYS_AHEAD = 90;

const startsAt = z.iso.datetime({ offset: true }).refine((value) => {
  const ahead = new Date(value).getTime() - Date.now();
  return ahead > 0 && ahead <= MEETUP_MAX_DAYS_AHEAD * 86_400_000;
}, `Choose a time in the next ${MEETUP_MAX_DAYS_AHEAD} days.`);

const terms = {
  startsAt,
  localityId: z.uuid(),
  placeType: z.enum(PLACE_TYPES),
  acknowledgeSafety: z.literal(true),
};
/** Which version of the plan the person was looking at, so nobody agrees to terms they have not seen. */
const version = z.number().int().positive();

export const proposeMeetupSchema = z.strictObject(terms);
export const rescheduleMeetupSchema = z.strictObject({ ...terms, version });
export const respondMeetupSchema = z
  .strictObject({ version, accept: z.boolean(), acknowledgeSafety: z.literal(true).optional() })
  .refine((v) => !v.accept || v.acknowledgeSafety, { message: 'Confirm that you have read the safety checklist.', path: ['acknowledgeSafety'] });
export const meetupFeedbackSchema = z.strictObject({
  outcome: z.enum(['MET', 'OTHER_DID_NOT_SHOW', 'DID_NOT_HAPPEN']),
  feltSafe: z.boolean(),
});
export const meetupQuerySchema = z.strictObject({ cursor: z.uuid().optional(), matchId: z.uuid().optional() });
