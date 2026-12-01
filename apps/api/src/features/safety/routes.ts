import { createReportSchema, pageQuerySchema, type ReportSnapshot } from '@pet/types';
import { Router } from 'express';
import { prisma } from '../../db';
import { HttpError, notFound, parse, rateLimit, uuidParam } from '../../lib/http';
import { PAGE_SIZE, toPage } from '../../lib/pagination';
import { requireAuth } from '../auth/session';
import { cancelOrphanedMeetups } from '../meetups/close';

/** Blocking and reporting are open to every signed-in account, including unverified ones. */
export function createSafetyRouter() {
  const router = Router();
  const blockLimit = rateLimit(30, 60_000);
  const reportLimit = rateLimit(10, 60_000);

  router.post('/owners/:id/block', blockLimit, requireAuth, async (req, res) => {
    const blockerId = req.user!.id;
    const blockedId = uuidParam(req.params.id);
    if (blockedId === blockerId) throw new HttpError(400, 'CANNOT_TARGET_SELF', 'You cannot block yourself.');
    if (!(await prisma.user.findUnique({ where: { id: blockedId }, select: { id: true } }))) throw notFound();
    await prisma.block.createMany({ data: [{ blockerId, blockedId }], skipDuplicates: true });
    await cancelOrphanedMeetups(blockerId);
    res.status(204).end();
  });

  router.delete('/owners/:id/block', blockLimit, requireAuth, async (req, res) => {
    await prisma.block.deleteMany({ where: { blockerId: req.user!.id, blockedId: uuidParam(req.params.id) } });
    res.status(204).end();
  });

  router.get('/me/blocks', requireAuth, async (req, res) => {
    const { cursor } = parse(pageQuerySchema, req.query);
    const rows = await prisma.block.findMany({
      // Ordered by blocked id, so the cursor still works after that block is removed.
      where: { blockerId: req.user!.id, ...(cursor ? { blockedId: { gt: cursor } } : {}) },
      orderBy: { blockedId: 'asc' },
      take: PAGE_SIZE + 1,
      select: {
        blockedId: true,
        createdAt: true,
        blocked: { select: { status: true, profile: { select: { displayName: true, profileVisible: true } } } },
      },
    });
    const list = rows.map(({ blockedId, createdAt, blocked }) => ({
      ownerId: blockedId,
      // Blocking must not reveal the name of someone whose profile is not shown.
      displayName: blocked.status === 'ACTIVE' && blocked.profile?.profileVisible ? blocked.profile.displayName : null,
      createdAt,
    }));
    res.json(toPage(list, (b) => b.ownerId));
  });

  router.post('/reports', reportLimit, requireAuth, async (req, res) => {
    const input = parse(createReportSchema, req.body);
    const reporterId = req.user!.id;
    let { targetOwnerId } = input;
    let pet: ReportSnapshot['pet'];
    if (input.targetPetId) {
      const found = await prisma.pet.findFirst({
        where: { id: input.targetPetId, deletedAt: null },
        select: { ownerId: true, name: true, breed: true, bio: true },
      });
      if (!found) throw notFound();
      const { ownerId, ...shown } = found;
      targetOwnerId = ownerId;
      pet = shown;
    }
    if (targetOwnerId === reporterId) throw new HttpError(400, 'CANNOT_TARGET_SELF', 'You cannot report yourself or your own pet.');
    let snapshot: ReportSnapshot | undefined;
    if (targetOwnerId) {
      const target = await prisma.user.findUnique({
        where: { id: targetOwnerId },
        select: { profile: { select: { displayName: true, bio: true } } },
      });
      if (!target) throw notFound();
      snapshot = { owner: target.profile!, ...(pet ? { pet } : {}) };
    }
    const report = await prisma.report.create({
      data: { ...input, targetOwnerId, reporterId, snapshot },
      select: { id: true, status: true, createdAt: true },
    });
    await cancelOrphanedMeetups(reporterId);
    res.status(201).json({ data: report });
  });

  return router;
}
