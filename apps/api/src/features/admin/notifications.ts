import type { StaffNotice, StaffNotifications } from '@pet/types';
import { prisma } from '../../db';
import type { Prisma } from '../../generated/prisma/client';

const SHOWN = 5;

/**
 * What needs a member of staff, worked out from the queues themselves: an entry goes away when it is dealt
 * with, so there is nothing to mark as read. `deletionRequests` is left out for those who may not see them.
 */
export async function staffNotifications(queues: {
  reports: Prisma.ReportWhereInput;
  photos: Prisma.MediaWhereInput;
  deletionRequests?: Prisma.UserWhereInput;
}): Promise<StaffNotifications> {
  const newest = { orderBy: { createdAt: 'desc' as const }, take: SHOWN };
  const deletions = queues.deletionRequests;
  const [reports, photos, requests, reportCount, photoCount, requestCount] = await Promise.all([
    prisma.report.findMany({ where: queues.reports, ...newest, select: { id: true, category: true, createdAt: true } }),
    prisma.media.findMany({ where: queues.photos, ...newest, select: { id: true, kind: true, createdAt: true } }),
    deletions
      ? prisma.user.findMany({ where: deletions, orderBy: { deletionRequestedAt: 'desc' }, take: SHOWN, select: { id: true, deletionRequestedAt: true } })
      : [],
    prisma.report.count({ where: queues.reports }),
    prisma.media.count({ where: queues.photos }),
    deletions ? prisma.user.count({ where: deletions }) : null,
  ]);
  const notice = (kind: StaffNotice['kind'], id: string, detail: string | null, at: Date): StaffNotice => ({ kind, id, detail, createdAt: at.toISOString() });
  const items = [
    ...reports.map((r) => notice('REPORT', r.id, r.category, r.createdAt)),
    ...photos.map((m) => notice('PHOTO', m.id, m.kind, m.createdAt)),
    ...requests.map((u) => notice('DELETION_REQUEST', u.id, null, u.deletionRequestedAt!)),
  ];
  return {
    waiting: { reports: reportCount, photos: photoCount, deletionRequests: requestCount },
    items: items.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, SHOWN),
  };
}
