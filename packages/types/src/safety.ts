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

/** Whole days ending today (UTC). Longer than three months is shown a week at a time. */
export const OVERVIEW_RANGES = ['7d', '30d', '90d', '52w'] as const;
export type OverviewRange = (typeof OVERVIEW_RANGES)[number];
export const OVERVIEW_WINDOWS: Record<OverviewRange, { days: number; step: number }> = {
  '7d': { days: 7, step: 1 },
  '30d': { days: 30, step: 1 },
  '90d': { days: 90, step: 1 },
  '52w': { days: 364, step: 7 },
};
export const overviewQuerySchema = z.strictObject({ range: z.enum(OVERVIEW_RANGES).default('30d') });

export const OVERVIEW_METRICS = ['owners', 'pets', 'matches', 'messages'] as const;
export type OverviewMetric = (typeof OVERVIEW_METRICS)[number];

/** The dashboard: counts only, nothing that identifies anyone. */
export type AdminOverview = {
  range: OverviewRange;
  /** First day of each point of the range, oldest first. A point is `step` days. */
  starts: string[];
  step: number;
  /** Per point, for the range and for the same number of days before it. */
  metrics: Record<OverviewMetric, { total: number; now: number[]; before: number[] }>;
  /** Owners who reached each step, each step counting only those who reached the one before. */
  funnel: { key: string; label: string; count: number }[];
  species: { species: string; count: number }[];
  cities: { city: string; count: number }[];
  safety: {
    reports: { now: number; before: number };
    casesClosed: number;
    photosApproved: number;
    photosRejected: number;
    categories: { category: string; count: number }[];
  };
  waiting: { reports: number; photos: number; deletionRequests: number; oldestNewReport: string | null; oldestPhoto: string | null };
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
