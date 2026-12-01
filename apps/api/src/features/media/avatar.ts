import { prisma } from '../../db';

/** The profile, only if this viewer may see it: display on, account active, no block in either direction. */
export const findShownProfile = (ownerId: string, viewerId: string) =>
  prisma.ownerProfile.findFirst({
    where: {
      userId: ownerId,
      profileVisible: true,
      user: { status: 'ACTIVE', blocksMade: { none: { blockedId: viewerId } }, blocksReceived: { none: { blockerId: viewerId } } },
    },
    include: { locality: true },
  });

/** The newest approved avatar. Whether others may see it also depends on findShownProfile. */
export async function approvedAvatarId(ownerId: string) {
  const avatar = await prisma.media.findFirst({
    where: { ownerId, kind: 'AVATAR', moderationStatus: 'APPROVED' },
    orderBy: { createdAt: 'desc' },
    select: { id: true },
  });
  return avatar?.id;
}
