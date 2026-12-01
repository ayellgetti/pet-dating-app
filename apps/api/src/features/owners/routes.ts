import { CONSENT_VERSION, deletionRequestSchema, updateMeSchema } from '@pet/types';
import { Router } from 'express';
import { prisma } from '../../db';
import type { OwnerProfile } from '../../generated/prisma/client';
import { HttpError, notFound, parse, rateLimit, uuidParam } from '../../lib/http';
import { verifyPassword } from '../../lib/security';
import { audit } from '../audit/audit';
import { requireAuth } from '../auth/session';
import { approvedAvatarId, findShownProfile } from '../media/avatar';

/** Settings whose change must be recorded as consent given or withdrawn. */
const CONSENT_FIELDS = [
  ['profileVisible', 'PUBLIC_PROFILE'],
  ['showLocation', 'PUBLIC_LOCATION'],
  ['marketingEmails', 'MARKETING'],
] as const;

/** The only owner fields other people may see. Add to it deliberately. */
async function publicProfile(p: OwnerProfile) {
  const avatarId = await approvedAvatarId(p.userId);
  return {
    id: p.userId,
    displayName: p.displayName,
    bio: p.bio,
    ...(avatarId ? { avatarId } : {}),
    ...(p.showLocation ? { countryCode: p.countryCode, region: p.region, cityOrArea: p.cityOrArea } : {}),
  };
}

/** The signed-in owner's own account, settings, and a preview of what others see. */
export async function loadMe(userId: string) {
  const { profile, emailVerifiedAt, roles, ...account } = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      status: true,
      emailVerifiedAt: true,
      deletionRequestedAt: true,
      profile: true,
      roles: { select: { role: true } },
    },
  });
  if (!profile) throw new Error(`Owner ${userId} has no profile`);
  const { userId: _, createdAt, updatedAt, ...settings } = profile;
  // The newest upload, in any review state. The preview carries only an approved one.
  const avatar = await prisma.media.findFirst({
    where: { ownerId: userId, kind: 'AVATAR' },
    orderBy: { createdAt: 'desc' },
    select: { id: true, moderationStatus: true },
  });
  return {
    ...account,
    // So a staff app knows what to show. Every staff route checks the database again.
    roles: roles.map((r) => r.role),
    emailVerified: !!emailVerifiedAt,
    ...settings,
    avatar,
    visibleToOthers: profile.profileVisible && account.status === 'ACTIVE',
    publicPreview: await publicProfile(profile),
  };
}

export function createOwnersRouter() {
  const router = Router();
  const passwordLimit = rateLimit(10, 60_000);

  router.get('/me', requireAuth, async (req, res) => {
    res.json({ data: await loadMe(req.user!.id) });
  });

  router.patch('/me', requireAuth, async (req, res) => {
    const input = parse(updateMeSchema, req.body);
    const userId = req.user!.id;
    await prisma.$transaction(async (tx) => {
      // The row lock keeps the status check and the consent history correct under concurrent requests.
      const [user] = await tx.$queryRaw<{ status: string }[]>`
        SELECT status::text AS status FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
      if (user?.status !== 'ACTIVE' && user?.status !== 'RESTRICTED') {
        throw new HttpError(403, 'ACCOUNT_NOT_EDITABLE', 'Verify your email to edit your profile. Accounts awaiting deletion cannot be edited.');
      }
      const before = await tx.ownerProfile.findUniqueOrThrow({ where: { userId } });
      await tx.ownerProfile.update({ where: { userId }, data: input });
      const consents = CONSENT_FIELDS.flatMap(([field, type]) => {
        const granted = input[field];
        return granted === undefined || granted === before[field]
          ? []
          : [{ userId, type, granted, version: CONSENT_VERSION, method: 'toggle' }];
      });
      await tx.consent.createMany({ data: consents });
    });
    res.json({ data: await loadMe(userId) });
  });

  // Records the request only. Deleting or anonymising data waits for the retention policy (doc 20, ADR-006).
  router.post('/me/deletion-request', passwordLimit, requireAuth, async (req, res) => {
    const { password } = parse(deletionRequestSchema, req.body);
    const userId = req.user!.id;
    const { passwordHash } = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { passwordHash: true } });
    if (!(await verifyPassword(password, passwordHash))) throw new HttpError(403, 'INVALID_PASSWORD', 'The password is incorrect.');
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.user.updateMany({
        // Matching the checked hash means a password reset in between cancels this request.
        where: { id: userId, passwordHash, status: { in: ['PENDING_VERIFICATION', 'ACTIVE', 'RESTRICTED'] } },
        data: { status: 'DELETION_REQUESTED', deletionRequestedAt: new Date() },
      });
      if (count) await audit(tx, { actorId: userId, action: 'account.deletion_requested', targetType: 'user', targetId: userId });
    });
    const me = await loadMe(userId);
    if (me.status !== 'DELETION_REQUESTED') {
      throw new HttpError(409, 'ACCOUNT_CHANGED', 'Your account changed. Please sign in again and retry.');
    }
    res.json({ data: me });
  });

  router.get('/owners/:id/public', requireAuth, async (req, res) => {
    if (req.user!.status !== 'ACTIVE') {
      throw new HttpError(403, 'VERIFICATION_REQUIRED', 'Only verified, active accounts can view profiles.');
    }
    const profile = await findShownProfile(uuidParam(req.params.id), req.user!.id);
    // Hidden and missing look the same, so the response does not reveal which accounts exist.
    if (!profile) throw notFound();
    res.json({ data: await publicProfile(profile) });
  });

  return router;
}
