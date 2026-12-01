import { prisma } from '../../db';
import type { Prisma } from '../../generated/prisma/client';
import { visibleMatches } from '../discovery/eligibility';

/** Plans that can still be changed or kept: proposed or agreed, and not yet due. */
export const upcoming = (): Prisma.MeetupWhereInput => ({ status: { in: ['PROPOSED', 'CONFIRMED'] }, startsAt: { gt: new Date() } });

export const participatedBy = (ownerId: string): Prisma.MeetupWhereInput => ({
  match: { OR: [{ ownerAId: ownerId }, { ownerBId: ownerId }] },
});

/**
 * Cancels this owner's upcoming plans whose match they can no longer use (block, report, unmatch,
 * suspension, hidden pet). It is written down, so lifting a block never brings a meeting back.
 * Called when one of those happens through the API, and again before plans are read or answered.
 */
export async function cancelOrphanedMeetups(ownerId: string) {
  const orphaned = await prisma.meetup.findMany({
    where: { AND: [upcoming(), participatedBy(ownerId), { match: { NOT: visibleMatches(ownerId) } }] },
  });
  for (const { id, version, startsAt, localityId, placeType } of orphaned) {
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.meetup.updateMany({ where: { AND: [{ id }, upcoming()] }, data: { status: 'CANCELLED' } });
      if (count) {
        const event = { meetupId: id, actorId: null, action: 'CANCELLED' as const, version, startsAt, localityId, placeType };
        await tx.meetupEvent.create({ data: event });
      }
    });
  }
}
