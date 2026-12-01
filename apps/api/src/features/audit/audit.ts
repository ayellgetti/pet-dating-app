import type { Prisma } from '../../generated/prisma/client';

/**
 * Records a state change or sensitive access. Pass the transaction client so the entry and the change
 * commit together. Keep metadata minimal: no secrets, emails, or report text.
 */
export async function audit(db: Prisma.TransactionClient, entry: Prisma.AuditLogUncheckedCreateInput) {
  await db.auditLog.create({ data: entry });
}
