import type { NotificationType, Prisma } from '../../generated/prisma/client';

/** The owner's setting that turns each notice off. Cancellations have none: nobody should go to a meetup that is off. */
const SETTING = {
  MATCH_CREATED: 'notifyMatches',
  MESSAGE_RECEIVED: 'notifyMessages',
  MEETUP_PROPOSED: 'notifyMeetups',
  MEETUP_ACCEPTED: 'notifyMeetups',
  MEETUP_DECLINED: 'notifyMeetups',
  MEETUP_RESCHEDULED: 'notifyMeetups',
  MEETUP_CANCELLED: null,
} as const satisfies Record<NotificationType, string | null>;

/** Write in the transaction of the thing reported, so a notice exists exactly when that does. */
export async function notify(tx: Prisma.TransactionClient, type: NotificationType, matchId: string, ownerIds: string[]) {
  const setting = SETTING[type];
  const wanting = setting
    ? (await tx.ownerProfile.findMany({ where: { userId: { in: ownerIds }, [setting]: true }, select: { userId: true } })).map((p) => p.userId)
    : ownerIds;
  // Only the latest of each kind per chat is kept, so one match cannot bury the others or grow the table.
  await tx.notification.deleteMany({ where: { matchId, type, ownerId: { in: wanting } } });
  await tx.notification.createMany({ data: wanting.map((ownerId) => ({ ownerId, type, matchId })) });
}
