import { Router } from 'express';
import { prisma } from '../../db';
import type { Prisma } from '../../generated/prisma/client';

/** Sending to one address is capped, so nobody can fill a stranger's inbox by asking again and again. */
export const EMAILS_PER_ADDRESS_PER_HOUR = 5;

/**
 * Writes email to the outbox table. Pass a transaction client to commit the email with other writes.
 * With an SMTP server configured it is then sent by `deliver.ts`; without one it stays here.
 */
export async function sendEmail(toEmail: string, subject: string, body: string, db: Prisma.TransactionClient = prisma) {
  if (!process.env.SMTP_HOST) {
    await db.emailOutbox.create({ data: { toEmail, subject, body } });
    return;
  }
  const recent = await db.emailOutbox.count({ where: { toEmail, createdAt: { gt: new Date(Date.now() - 3_600_000) } } });
  const send = recent < EMAILS_PER_ADDRESS_PER_HOUR;
  // One over the cap is recorded without its link, and never sent.
  await db.emailOutbox.create({ data: { toEmail, subject, body: send ? body : '', nextAttemptAt: send ? new Date() : null } });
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
