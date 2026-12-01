import { DISCOVERY_NOTICE } from '@pet/types';
import type { Prisma } from '../../generated/prisma/client';

/** Offered by its owner for social discovery, having seen the current notice. */
const offered = {
  deletedAt: null,
  status: 'ACTIVE',
  intents: { some: { intent: 'SOCIAL', discoveryEnabled: true, noticeVersion: DISCOVERY_NOTICE.version } },
} satisfies Prisma.PetWhereInput;

/** The searching owner's own pet must be offered too: nobody browses without being visible. */
export const ownOfferedPet = (petId: string, ownerId: string): Prisma.PetWhereInput => ({ ...offered, id: petId, ownerId });

/**
 * Another owner's pet that this viewer may discover. Every discovery surface, photos included,
 * must go through here so that the exclusions cannot differ between them.
 */
export const discoverableBy = (viewerId: string): Prisma.PetWhereInput => ({
  ...offered,
  ownerId: { not: viewerId },
  owner: {
    status: 'ACTIVE',
    blocksMade: { none: { blockedId: viewerId } },
    blocksReceived: { none: { blockerId: viewerId } },
    // Someone the viewer has reported is not shown to them again.
    reportsReceived: { none: { reporterId: viewerId } },
  },
});
