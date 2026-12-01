import { Router } from 'express';
import { prisma } from '../../db';
import type { Prisma } from '../../generated/prisma/client';

/**
 * Writes email to the local outbox table. Pass a transaction client to commit the email with other writes.
 * shortcut: no real delivery. When a provider is chosen (doc 20, ADR-003), send after commit, never inside a transaction.
 */
export async function sendEmail(toEmail: string, subject: string, body: string, db: Prisma.TransactionClient = prisma) {
  await db.emailOutbox.create({ data: { toEmail, subject, body } });
}

/** Development only. Mounted only when ENABLE_DEV_OUTBOX=true, because rows contain live tokens. */
export const devOutboxRouter = Router();
devOutboxRouter.get('/dev/outbox', async (req, res) => {
  const to = typeof req.query.to === 'string' ? req.query.to.toLowerCase() : undefined;
  const rows = await prisma.emailOutbox.findMany({
    where: to ? { toEmail: to } : {},
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  res.json({ data: rows });
});
