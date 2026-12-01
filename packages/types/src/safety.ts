import { z } from 'zod';
import { clearableText, requiredText } from './fields';

export const REPORT_CATEGORIES = [
  'HARASSMENT',
  'SCAM_OR_IMPERSONATION',
  'INAPPROPRIATE_CONTENT',
  'ANIMAL_ABUSE_OR_NEGLECT',
  'UNLAWFUL_BREEDING_OR_TRAFFICKING',
  'UNSAFE_MEETUP',
  'UNDERAGE_ACCOUNT',
  'SPAM_OR_SOLICITATION',
  'PRIVACY_VIOLATION',
  'OTHER',
] as const;

export const REPORT_STATUSES = ['NEW', 'TRIAGED', 'UNDER_REVIEW', 'ACTIONED', 'NO_VIOLATION', 'ESCALATED', 'CLOSED'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

/** The case lifecycle from docs/14. A status may only move along these arrows. */
export const REPORT_TRANSITIONS: Record<ReportStatus, readonly ReportStatus[]> = {
  NEW: ['TRIAGED'],
  TRIAGED: ['UNDER_REVIEW'],
  UNDER_REVIEW: ['ACTIONED', 'NO_VIOLATION', 'ESCALATED'],
  ACTIONED: ['CLOSED'],
  NO_VIOLATION: ['CLOSED'],
  ESCALATED: ['CLOSED'],
  CLOSED: [],
};

/** The reported text as it read when the report was filed, so that editing it later hides nothing. */
export type ReportSnapshot = {
  owner: { displayName: string; bio: string | null };
  /** Present when a pet was reported. */
  pet?: { name: string; breed: string | null; bio: string | null };
};

/** A report about an owner, about a pet, or about the platform (neither). */
export const createReportSchema = z
  .strictObject({
    category: z.enum(REPORT_CATEGORIES),
    targetOwnerId: z.uuid().optional(),
    targetPetId: z.uuid().optional(),
    details: clearableText(2000),
  })
  .refine((v) => !(v.targetOwnerId && v.targetPetId), 'Report one owner or one pet at a time.');

export const pageQuerySchema = z.strictObject({ cursor: z.uuid().optional() });
export const reportQuerySchema = z.strictObject({ cursor: z.uuid().optional(), status: z.enum(REPORT_STATUSES).optional() });

export const reportStatusSchema = z.strictObject({
  status: z.enum(REPORT_STATUSES),
  reason: requiredText(1000),
  evidenceRef: clearableText(200),
});

/** Suspend or restore the owner a report is about. */
export const suspensionSchema = z.strictObject({
  suspended: z.boolean(),
  reason: requiredText(1000),
  evidenceRef: clearableText(200),
});

export const mediaDecisionSchema = z
  .strictObject({ decision: z.enum(['APPROVED', 'REJECTED']), reason: clearableText(500) })
  .refine((v) => v.decision === 'APPROVED' || !!v.reason, { message: 'Say why it was rejected.', path: ['reason'] });

export const OVERVIEW_PERIODS = ['daily', 'weekly', 'monthly'] as const;
export type OverviewPeriod = (typeof OVERVIEW_PERIODS)[number];
export const overviewQuerySchema = z.strictObject({ period: z.enum(OVERVIEW_PERIODS).default('daily') });

export type OverviewCount = { total: number; last7: number; previous7: number };
/** The administrator's dashboard: counts only, nothing that identifies anyone. */
export type AdminOverview = {
  totals: Record<'owners' | 'pets' | 'matches' | 'messages', OverviewCount>;
  /** Oldest first, one point for each day, week (from Monday) or month, in UTC. */
  series: { start: string; owners: number; matches: number }[];
  species: { species: string; count: number }[];
  cities: { city: string; count: number }[];
  waiting: { reports: number; photos: number; deletionRequests: number };
};

export type StaffNotice = {
  kind: 'REPORT' | 'PHOTO' | 'DELETION_REQUEST';
  id: string;
  /** The report category or the kind of photo. Nothing that identifies a person. */
  detail: string | null;
  createdAt: string;
};
export type StaffNotifications = {
  /** `deletionRequests` is null for someone who may not see them. */
  waiting: { reports: number; photos: number; deletionRequests: number | null };
  /** The newest few of everything waiting. */
  items: StaffNotice[];
};
