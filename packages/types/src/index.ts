import { z } from 'zod';
import { clearableText, pastDate, requiredText } from './fields';

export * from './discovery';
export * from './legal';
export * from './localities';
export * from './meetups';
export * from './notifications';
export * from './pets';
export * from './safety';

export const CONSENT_VERSION = '2026-11-30';
export const MIN_OWNER_AGE = 18;

export const ACCOUNT_STATUSES = [
  'PENDING_VERIFICATION',
  'ACTIVE',
  'RESTRICTED',
  'SUSPENDED',
  'DELETION_REQUESTED',
  'DELETED',
] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

/** True when someone born on `dob` (YYYY-MM-DD) has turned 18 on today's UTC calendar date. */
export function isAdult(dob: string, now = new Date()): boolean {
  const [y, m, d] = dob.split('-').map(Number) as [number, number, number];
  const ty = now.getUTCFullYear();
  const tm = now.getUTCMonth() + 1;
  const td = now.getUTCDate();
  const age = ty - y - (tm < m || (tm === m && td < d) ? 1 : 0);
  return age >= MIN_OWNER_AGE;
}

// Cleaned before the format check: phone autofill often adds a trailing space.
const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const password = z.string().min(10, 'Use at least 10 characters.').max(128);

const displayName = requiredText(60);

export const registerSchema = z.strictObject({
  email,
  password,
  displayName,
  dateOfBirth: pastDate,
  acceptTerms: z.literal(true),
  acceptPrivacy: z.literal(true),
  acceptCommunityRules: z.literal(true),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.strictObject({ email, password: z.string().min(1).max(128) });

export const emailOnlySchema = z.strictObject({ email });
export const verifyEmailSchema = z.strictObject({ token: z.string().min(20).max(200), password: z.string().min(1).max(128) });
export const resetPasswordSchema = z.strictObject({ token: z.string().min(20).max(200), password });
export const changePasswordSchema = z.strictObject({ currentPassword: z.string().min(1).max(128), newPassword: password });

export const updateMeSchema = z
  .strictObject({
    displayName: displayName.optional(),
    bio: clearableText(500),
    localityId: z.uuid().nullable().optional(),
    preferredLanguage: z.string().regex(/^[a-z]{2}$/, 'Use a two-letter language code.').optional(),
    profileVisible: z.boolean().optional(),
    showLocation: z.boolean().optional(),
    notifyMatches: z.boolean().optional(),
    notifyMessages: z.boolean().optional(),
    notifyMeetups: z.boolean().optional(),
    marketingEmails: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Send at least one field to change.');

export const deletionRequestSchema = z.strictObject({ password: z.string().min(1).max(128) });
