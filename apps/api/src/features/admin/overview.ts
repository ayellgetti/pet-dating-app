import type { AdminOverview, OverviewPeriod } from '@pet/types';
import { prisma } from '../../db';
import type { Prisma } from '../../generated/prisma/client';

const DAY = 86_400_000;
/** How many points each period shows. */
const POINTS: Record<OverviewPeriod, number> = { daily: 30, weekly: 12, monthly: 12 };

/** The first day of each period, oldest first, ending with the one now running. Weeks start on Monday, in UTC. */
function starts(period: OverviewPeriod, now = new Date()) {
  const [y, m, d] = [now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()];
  const monday = d - ((now.getUTCDay() + 6) % 7);
  return Array.from({ length: POINTS[period] }, (_, index) => {
    const back = POINTS[period] - 1 - index;
    return new Date(period === 'monthly' ? Date.UTC(y, m - back, 1) : period === 'weekly' ? Date.UTC(y, m, monday - back * 7) : Date.UTC(y, m, d - back));
  });
}

type Bucket = { start: Date; count: number };

/** Counts for the dashboard. `waiting` uses the same filters as the queues, so the numbers agree with them. */
export async function overview(
  period: OverviewPeriod,
  queues: { reports: Prisma.ReportWhereInput; photos: Prisma.MediaWhereInput; deletionRequests: Prisma.UserWhereInput },
): Promise<AdminOverview> {
  const week = new Date(Date.now() - 7 * DAY);
  const fortnight = new Date(Date.now() - 14 * DAY);
  const recent = { createdAt: { gt: week } };
  const before = { createdAt: { gt: fortnight, lte: week } };
  const count = async <W>(table: { count: (args: { where: W }) => Promise<number> }, where: object = {}) => {
    const [total, last7, previous7] = await Promise.all([where, { ...where, ...recent }, { ...where, ...before }].map((w) => table.count({ where: w as W })));
    return { total: total!, last7: last7!, previous7: previous7! };
  };

  const dates = starts(period);
  const unit = { daily: 'day', weekly: 'week', monthly: 'month' }[period];
  // Times are stored in UTC without a zone, so truncating them groups by UTC day.
  const [owners, matches] = await Promise.all([
    prisma.$queryRaw<Bucket[]>`SELECT date_trunc(${unit}, created_at) AS start, count(*)::int AS count FROM users WHERE created_at >= ${dates[0]} GROUP BY 1`,
    prisma.$queryRaw<Bucket[]>`SELECT date_trunc(${unit}, created_at) AS start, count(*)::int AS count FROM matches WHERE created_at >= ${dates[0]} GROUP BY 1`,
  ]);
  const at = (rows: Bucket[], date: Date) => rows.find((row) => row.start.getTime() === date.getTime())?.count ?? 0;

  const [totals, species, cities, waiting] = await Promise.all([
    Promise.all([count(prisma.user), count(prisma.pet, { deletedAt: null }), count(prisma.match), count(prisma.message)]),
    prisma.pet.groupBy({ by: ['species'], where: { deletedAt: null }, _count: { _all: true } }),
    prisma.$queryRaw<{ city: string; count: number }[]>`
      SELECT l.city, count(*)::int AS count FROM owner_profiles p JOIN localities l ON l.id = p.locality_id GROUP BY l.city ORDER BY count DESC, l.city`,
    Promise.all([
      prisma.report.count({ where: queues.reports }),
      prisma.media.count({ where: queues.photos }),
      prisma.user.count({ where: queues.deletionRequests }),
    ]),
  ]);

  return {
    totals: { owners: totals[0], pets: totals[1], matches: totals[2], messages: totals[3] },
    series: dates.map((date) => ({ start: date.toISOString().slice(0, 10), owners: at(owners, date), matches: at(matches, date) })),
    species: species.map((row) => ({ species: row.species, count: row._count._all })).sort((a, b) => b.count - a.count || a.species.localeCompare(b.species)),
    cities,
    waiting: { reports: waiting[0], photos: waiting[1], deletionRequests: waiting[2] },
  };
}
