import {
  mediaDecisionSchema,
  overviewQuerySchema,
  pageQuerySchema,
  REPORT_TRANSITIONS,
  reportQuerySchema,
  reportStatusSchema,
  suspensionSchema,
} from '@pet/types';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { prisma } from '../../db';
import type { Prisma, StaffRole } from '../../generated/prisma/client';
import { HttpError, notFound, parse, uuidParam } from '../../lib/http';
import { pageArgs, toPage } from '../../lib/pagination';
import { audit } from '../audit/audit';
import { requireAuth } from '../auth/session';
import { sendStoredImage } from '../media/storage';
import { cancelMeetupsOf } from '../meetups/close';
import { staffNotifications } from './notifications';
import { overview } from './overview';

/** Roles are read from the database on every request. Nothing the client sends can add one. */
const requireRole = (...roles: StaffRole[]) => async (req: Request, _res: Response, next: NextFunction) => {
  const allowed =
    req.user!.status === 'ACTIVE' &&
    (await prisma.roleAssignment.findFirst({ where: { userId: req.user!.id, role: { in: roles } } }));
  if (!allowed) return next(new HttpError(403, 'FORBIDDEN', 'You do not have access to this.'));
  next();
};

/** Staff never see or handle a case they filed or are named in. */
const reportsFor = (staffId: string): Prisma.ReportWhereInput => ({
  reporterId: { not: staffId },
  OR: [{ targetOwnerId: null }, { targetOwnerId: { not: staffId } }],
});

/** Staff never review their own uploads. Files of deleted pets are out of review. */
const mediaFor = (staffId: string): Prisma.MediaWhereInput => ({
  ownerId: { not: staffId },
  OR: [{ petId: null }, { pet: { deletedAt: null } }],
});

/** Accounts that asked to be deleted and still exist. */
const awaitingDeletion: Prisma.UserWhereInput = { deletionRequestedAt: { not: null }, status: { not: 'DELETED' } };

const conflict = () => new HttpError(409, 'STATUS_CONFLICT', 'This change is not possible from the current status. Reload and try again.');

export function createAdminRouter() {
  const router = Router();
  const moderator = [requireAuth, requireRole('MODERATOR', 'ADMIN')] as const;
  const admin = [requireAuth, requireRole('ADMIN')] as const;

  // New reports, photos waiting and, for an administrator, deletion requests. Ids and kinds only, so not audited.
  router.get('/admin/notifications', ...moderator, async (req, res) => {
    const staffId = req.user!.id;
    const isAdmin = await prisma.roleAssignment.findFirst({ where: { userId: staffId, role: 'ADMIN' } });
    res.json({
      data: await staffNotifications({
        reports: { ...reportsFor(staffId), status: 'NEW' },
        photos: { ...mediaFor(staffId), moderationStatus: 'PENDING' },
        deletionRequests: isAdmin ? awaitingDeletion : undefined,
      }),
    });
  });

  // Oldest first. Without a status filter, everything not yet closed.
  router.get('/admin/reports', ...moderator, async (req, res) => {
    const { cursor, status } = parse(reportQuerySchema, req.query);
    const rows = await prisma.report.findMany({
      where: { ...reportsFor(req.user!.id), status: status ?? { not: 'CLOSED' } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      ...pageArgs(cursor),
      // No free text in the list: opening a case is what gets audited.
      select: { id: true, category: true, status: true, createdAt: true, reporterId: true, targetOwnerId: true, targetPetId: true },
    });
    res.json(toPage(rows, (r) => r.id, cursor));
  });

  router.get('/admin/reports/:id', ...moderator, async (req, res) => {
    const id = uuidParam(req.params.id);
    const report = await prisma.report.findFirst({
      where: { id, ...reportsFor(req.user!.id) },
      include: {
        actions: { orderBy: { createdAt: 'asc' } },
        targetOwner: { select: { id: true, status: true, profile: { select: { displayName: true, bio: true } } } },
        targetPet: { select: { id: true, name: true, species: true, bio: true, deletedAt: true } },
      },
    });
    if (!report) throw notFound();
    await audit(prisma, { actorId: req.user!.id, action: 'report.view', targetType: 'report', targetId: id });
    const owner = report.targetOwner;
    res.json({ data: { ...report, targetOwner: owner && { id: owner.id, status: owner.status, ...owner.profile } } });
  });

  router.post('/admin/reports/:id/status', ...moderator, async (req, res) => {
    const id = uuidParam(req.params.id);
    const { status, reason, evidenceRef } = parse(reportStatusSchema, req.body);
    const actorId = req.user!.id;
    await prisma.$transaction(async (tx) => {
      const report = await tx.report.findFirst({ where: { id, ...reportsFor(actorId) }, select: { status: true } });
      if (!report) throw notFound();
      const from = report.status;
      if (!REPORT_TRANSITIONS[from].includes(status)) throw conflict();
      // Matching the old status means only one of two simultaneous changes wins.
      const { count } = await tx.report.updateMany({ where: { id, status: from }, data: { status } });
      if (!count) throw conflict();
      await tx.reportAction.create({ data: { reportId: id, actorId, fromStatus: from, toStatus: status, reason, evidenceRef } });
      await audit(tx, { actorId, action: 'report.status', targetType: 'report', targetId: id, metadata: { from, to: status } });
    });
    res.json({ data: { id, status } });
  });

  // Done from a case, so it always has a report, a reason and a place in that case's history.
  router.post('/admin/reports/:id/suspension', ...moderator, async (req, res) => {
    const id = uuidParam(req.params.id);
    const { suspended, reason, evidenceRef } = parse(suspensionSchema, req.body);
    const actorId = req.user!.id;
    const account = await prisma.$transaction(async (tx) => {
      const report = await tx.report.findFirst({ where: { id, ...reportsFor(actorId) }, select: { status: true, targetOwnerId: true } });
      if (!report) throw notFound();
      const userId = report.targetOwnerId;
      if (!userId) throw conflict();
      // A case that found nothing wrong, or is over, is no ground for a new suspension. Restoring is always possible.
      if (suspended && (report.status === 'NO_VIOLATION' || report.status === 'CLOSED')) throw conflict();
      // Locked, so what is restored cannot change between reading and writing it.
      await tx.$queryRaw`SELECT 1 FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
      const user = await tx.user.findUniqueOrThrow({
        where: { id: userId },
        select: { status: true, emailVerifiedAt: true, deletionRequestedAt: true, roles: true },
      });
      if (user.roles.length && !(await tx.roleAssignment.findFirst({ where: { userId: actorId, role: 'ADMIN' } }))) {
        throw new HttpError(403, 'FORBIDDEN', 'Only an administrator can suspend or restore a staff account.');
      }
      if (user.status === 'DELETED' || (user.status === 'SUSPENDED') === suspended) throw conflict();
      // shortcut: nothing sets RESTRICTED yet. Once something does, remember the status held before suspension.
      const restored = user.deletionRequestedAt ? 'DELETION_REQUESTED' : user.emailVerifiedAt ? 'ACTIVE' : 'PENDING_VERIFICATION';
      const status = suspended ? 'SUSPENDED' : restored;
      await tx.user.update({ where: { id: userId }, data: { status } });
      // Restoring must not bring old sign-ins back to life.
      if (suspended) await tx.session.deleteMany({ where: { userId } });
      const accountAction = suspended ? 'SUSPENDED' : 'RESTORED';
      await tx.reportAction.create({
        data: { reportId: id, actorId, fromStatus: report.status, toStatus: report.status, accountAction, reason, evidenceRef },
      });
      const action = `account.${accountAction.toLowerCase()}`;
      await audit(tx, { actorId, action, targetType: 'user', targetId: userId, metadata: { reportId: id } });
      return { id: userId, status };
    });
    // The other owner must not be left expecting a meeting.
    if (suspended) await cancelMeetupsOf(account.id);
    res.json({ data: account });
  });

  router.get('/admin/media', ...moderator, async (req, res) => {
    const { cursor } = parse(pageQuerySchema, req.query);
    const rows = await prisma.media.findMany({
      where: { ...mediaFor(req.user!.id), moderationStatus: 'PENDING' },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      ...pageArgs(cursor),
      select: { id: true, ownerId: true, petId: true, kind: true, createdAt: true },
    });
    res.json(toPage(rows, (m) => m.id, cursor));
  });

  router.get('/admin/media/:id/file', ...moderator, async (req, res) => {
    const id = uuidParam(req.params.id);
    if (!(await prisma.media.findFirst({ where: { id, ...mediaFor(req.user!.id) }, select: { id: true } }))) throw notFound();
    await audit(prisma, { actorId: req.user!.id, action: 'media.view', targetType: 'media', targetId: id });
    await sendStoredImage(res, id);
  });

  // Waiting files can be approved or rejected. Approved files can still be taken down.
  router.post('/admin/media/:id/decision', ...moderator, async (req, res) => {
    const id = uuidParam(req.params.id);
    const { decision, reason } = parse(mediaDecisionSchema, req.body);
    const actorId = req.user!.id;
    await prisma.$transaction(async (tx) => {
      if (!(await tx.media.findFirst({ where: { id, ...mediaFor(actorId) }, select: { id: true } }))) throw notFound();
      const from = decision === 'APPROVED' ? (['PENDING'] as const) : (['PENDING', 'APPROVED'] as const);
      const { count } = await tx.media.updateMany({
        where: { id, moderationStatus: { in: [...from] } },
        data: { moderationStatus: decision },
      });
      if (!count) throw conflict();
      const action = `media.${decision.toLowerCase()}`;
      await audit(tx, { actorId, action, targetType: 'media', targetId: id, metadata: reason ? { reason } : undefined });
    });
    res.json({ data: { id, moderationStatus: decision } });
  });

  // Accounts waiting to be deleted, longest first. A suspended account keeps its place.
  router.get('/admin/deletion-requests', ...admin, async (req, res) => {
    const { cursor } = parse(pageQuerySchema, req.query);
    const rows = await prisma.user.findMany({
      where: awaitingDeletion,
      orderBy: [{ deletionRequestedAt: 'asc' }, { id: 'asc' }],
      ...pageArgs(cursor),
      select: { id: true, email: true, status: true, deletionRequestedAt: true },
    });
    const { data, meta } = toPage(rows, (u) => u.id, cursor);
    const actorId = req.user!.id;
    // Email addresses are personal data, so each look is recorded. The entry is about the list, not one account.
    await audit(prisma, { actorId, action: 'deletion_requests.view', targetType: 'deletion_requests', targetId: actorId, metadata: { shown: data.length } });
    res.json({ data: data.map(({ deletionRequestedAt, ...user }) => ({ ...user, requestedAt: deletionRequestedAt })), meta });
  });

  // Counts only, so a look is not audited.
  router.get('/admin/overview', ...admin, async (req, res) => {
    const { period } = parse(overviewQuerySchema, req.query);
    const staffId = req.user!.id;
    res.json({
      data: await overview(period, {
        reports: { ...reportsFor(staffId), status: { not: 'CLOSED' } },
        photos: { ...mediaFor(staffId), moderationStatus: 'PENDING' },
        deletionRequests: awaitingDeletion,
      }),
    });
  });

  router.get('/admin/audit-logs', ...admin, async (req, res) => {
    const { cursor } = parse(pageQuerySchema, req.query);
    const rows = await prisma.auditLog.findMany({ orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], ...pageArgs(cursor) });
    res.json(toPage(rows, (a) => a.id, cursor));
  });

  return router;
}
