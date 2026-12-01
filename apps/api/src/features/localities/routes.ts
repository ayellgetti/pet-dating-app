import { Router } from 'express';
import { prisma } from '../../db';
import { requireAuth } from '../auth/session';

export function createLocalitiesRouter() {
  const router = Router();

  // The choices for an owner's location. Names only: coordinates are never sent to clients.
  // shortcut: returns every active place at once, which suits a few hundred; add city filtering beyond that.
  router.get('/localities', requireAuth, async (_req, res) => {
    const places = await prisma.locality.findMany({
      where: { active: true },
      orderBy: [{ city: 'asc' }, { isCityWide: 'desc' }, { name: 'asc' }],
      select: { id: true, countryCode: true, region: true, city: true, name: true, isCityWide: true, source: true },
    });
    res.json({ data: places });
  });

  return router;
}
