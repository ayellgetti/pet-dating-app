import { mediaDecisionSchema, pageQuerySchema, REPORT_TRANSITIONS, reportQuerySchema, reportStatusSchema } from '@pet/types';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { prisma } from '../../db';
import type { Prisma, StaffRole } from '../../generated/prisma/client';
import { HttpError, notFound, parse, uuidParam } from '../../lib/http';
import { pageArgs, toPage } from '../../lib/pagination';
import { audit } from '../audit/audit';
import { requireAuth } from '../auth/session';
import { sendStoredImage } from '../media/storage';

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

const conflict = () => new HttpError(409, 'STATUS_CONFLICT', 'This change is not possible from the current status. Reload and try again.');

export function createAdminRouter() {
  const router = Router();
  const moderator = [requireAuth, requireRole('MODERATOR', 'ADMIN')] as const;
  const admin = [requireAuth, requireRole('ADMIN')] as const;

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

  router.get('/admin/audit-logs', ...admin, async (req, res) => {
    const { cursor } = parse(pageQuerySchema, req.query);
    const rows = await prisma.auditLog.findMany({ orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], ...pageArgs(cursor) });
    res.json(toPage(rows, (a) => a.id, cursor));
  });

  return router;
}
