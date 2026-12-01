import { OVERVIEW_METRICS, OVERVIEW_WINDOWS, type AdminOverview, type OverviewMetric, type OverviewRange } from '@pet/types';
import { prisma } from '../../db';
import type { Prisma } from '../../generated/prisma/client';

const DAY = 86_400_000;
type DayCount = { day: Date; count: number };

/** Midnight (UTC) today, so every range is whole days that end with today. */
const today = () => new Date(Math.floor(Date.now() / DAY) * DAY);

/** One count for every day from `from`, oldest first, with zeros where nothing happened. */
function perDay(rows: DayCount[], from: Date, days: number) {
  const counts = new Map(rows.map((row) => [row.day.getTime(), row.count]));
  return Array.from({ length: days }, (_, index) => counts.get(from.getTime() + index * DAY) ?? 0);
}

/** Adds up each run of `step` days. */
const group = (days: number[], step: number) =>
  Array.from({ length: days.length / step }, (_, index) => days.slice(index * step, (index + 1) * step).reduce((a, b) => a + b, 0));

/** The owners who reached each step, each step counting only those who reached the one before. Staff are not owners here. */
async function funnel() {
  const steps: [key: string, label: string, where: Prisma.UserWhereInput][] = [
    ['signedUp', 'Signed up', { roles: { none: {} } }],
    ['verified', 'Verified their email', { emailVerifiedAt: { not: null } }],
    ['place', 'Chose a place', { profile: { localityId: { not: null } } }],
    ['pet', 'Added a pet', { pets: { some: { deletedAt: null } } }],
    [
      'social',
      'Offered a pet for social discovery',
      { pets: { some: { deletedAt: null, status: 'ACTIVE', intents: { some: { intent: 'SOCIAL', discoveryEnabled: true } } } } },
    ],
    ['matched', 'Got a match', { OR: [{ matchesAsA: { some: {} } }, { matchesAsB: { some: {} } }] }],
    ['chatted', 'Sent a message', { messages: { some: {} } }],
  ];
  const reached: Prisma.UserWhereInput[] = [];
  return Promise.all(
    steps.map(async ([key, label, where]) => {
      reached.push(where);
      return { key, label, count: await prisma.user.count({ where: { AND: [...reached] } }) };
    }),
  );
}

/**
 * Counts for the dashboard, all grouped by UTC day. `waiting` uses the same filters as the queues, so the numbers
 * agree with them.
 * shortcut: worked out on every look, which scans the messages table. Add an index or a daily summary when it grows.
 */
export async function overview(
  range: OverviewRange,
  queues: { reports: Prisma.ReportWhereInput; photos: Prisma.MediaWhereInput; deletionRequests: Prisma.UserWhereInput },
): Promise<AdminOverview> {
  const { days, step } = OVERVIEW_WINDOWS[range];
  const start = new Date(today().getTime() - (days - 1) * DAY);
  const earlier = new Date(start.getTime() - days * DAY);

  // Times are stored in UTC without a zone, so truncating them groups by UTC day.
  const byDay: Record<OverviewMetric, () => Promise<DayCount[]>> = {
    owners: () => prisma.$queryRaw`SELECT date_trunc('day', created_at) AS day, count(*)::int AS count FROM users WHERE created_at >= ${earlier} GROUP BY 1`,
    pets: () => prisma.$queryRaw`SELECT date_trunc('day', created_at) AS day, count(*)::int AS count FROM pets WHERE deleted_at IS NULL AND created_at >= ${earlier} GROUP BY 1`,
    matches: () => prisma.$queryRaw`SELECT date_trunc('day', created_at) AS day, count(*)::int AS count FROM matches WHERE created_at >= ${earlier} GROUP BY 1`,
    messages: () => prisma.$queryRaw`SELECT date_trunc('day', created_at) AS day, count(*)::int AS count FROM messages WHERE created_at >= ${earlier} GROUP BY 1`,
  };
  const totals = {
    owners: () => prisma.user.count(),
    pets: () => prisma.pet.count({ where: { deletedAt: null } }),
    matches: () => prisma.match.count(),
    messages: () => prisma.message.count(),
  };
  const measures = await Promise.all(
    OVERVIEW_METRICS.map(async (metric) => {
      const [rows, total] = await Promise.all([byDay[metric](), totals[metric]()]);
      const points = group(perDay(rows, earlier, days * 2), step);
      return [metric, { total, before: points.slice(0, days / step), now: points.slice(days / step) }] as const;
    }),
  );

  const inRange = { createdAt: { gte: start } };
  const decided = (action: string) => prisma.auditLog.count({ where: { action, createdAt: { gte: start } } });
  const [owners, species, cities, reportsNow, reportsBefore, categories, casesClosed, approved, rejected, waiting] = await Promise.all([
    funnel(),
    prisma.pet.groupBy({ by: ['species'], where: { deletedAt: null }, _count: { _all: true } }),
    prisma.$queryRaw<{ city: string; count: number }[]>`
      SELECT l.city, count(*)::int AS count FROM owner_profiles p JOIN localities l ON l.id = p.locality_id GROUP BY l.city ORDER BY count DESC, l.city`,
    prisma.report.count({ where: inRange }),
    prisma.report.count({ where: { createdAt: { gte: earlier, lt: start } } }),
    prisma.report.groupBy({ by: ['category'], where: inRange, _count: { _all: true } }),
    prisma.reportAction.count({ where: { toStatus: 'CLOSED', ...inRange } }),
    decided('media.approved'),
    decided('media.rejected'),
    Promise.all([
      prisma.report.count({ where: queues.reports }),
      prisma.media.count({ where: queues.photos }),
      prisma.user.count({ where: queues.deletionRequests }),
      prisma.report.findFirst({ where: { AND: [queues.reports, { status: 'NEW' }] }, orderBy: { createdAt: 'asc' }, select: { createdAt: true } }),
      prisma.media.findFirst({ where: queues.photos, orderBy: { createdAt: 'asc' }, select: { createdAt: true } }),
    ]),
  ]);

  return {
    range,
    step,
    starts: Array.from({ length: days / step }, (_, index) => new Date(start.getTime() + index * step * DAY).toISOString().slice(0, 10)),
    metrics: Object.fromEntries(measures) as AdminOverview['metrics'],
    funnel: owners,
    species: species.map((row) => ({ species: row.species, count: row._count._all })).sort((a, b) => b.count - a.count || a.species.localeCompare(b.species)),
    cities,
    safety: {
      reports: { now: reportsNow, before: reportsBefore },
      casesClosed,
      photosApproved: approved,
      photosRejected: rejected,
      categories: categories.map((row) => ({ category: row.category, count: row._count._all })).sort((a, b) => b.count - a.count || a.category.localeCompare(b.category)),
    },
    waiting: {
      reports: waiting[0],
      photos: waiting[1],
      deletionRequests: waiting[2],
      oldestNewReport: waiting[3]?.createdAt.toISOString() ?? null,
      oldestPhoto: waiting[4]?.createdAt.toISOString() ?? null,
    },
  };
}
