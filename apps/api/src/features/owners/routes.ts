import { changePasswordSchema, CONSENT_VERSION, deletionRequestSchema, LOCATION_CHANGES_PER_DAY, updateMeSchema } from '@pet/types';
import { Router } from 'express';
import { prisma } from '../../db';
import type { Locality, OwnerProfile, Prisma } from '../../generated/prisma/client';
import { HttpError, notFound, parse, rateLimit, uuidParam } from '../../lib/http';
import { hashPassword, verifyPassword } from '../../lib/security';
import { audit } from '../audit/audit';
import { requireAuth, startSession } from '../auth/session';
import { sendEmail } from '../email/outbox';
import { toPlace } from '../localities/place';
import { approvedAvatarId, findShownProfile } from '../media/avatar';

/** Settings whose change must be recorded as consent given or withdrawn. */
const CONSENT_FIELDS = [
  ['profileVisible', 'PUBLIC_PROFILE'],
  ['showLocation', 'PUBLIC_LOCATION'],
  ['marketingEmails', 'MARKETING'],
] as const;

const DAY = 86_400_000;

/** Choosing a different place counts against the daily limit. Clearing the location never does. */
async function recordLocationChange(tx: Prisma.TransactionClient, userId: string, localityId: string) {
  if (!(await tx.locality.findFirst({ where: { id: localityId, active: true }, select: { id: true } }))) {
    const fields = [{ path: 'localityId', message: 'Choose a place from the list.' }];
    throw new HttpError(400, 'VALIDATION_ERROR', 'Please review the submitted information.', fields);
  }
  // Older entries no longer matter, so they are not kept.
  await tx.locationChange.deleteMany({ where: { userId, createdAt: { lte: new Date(Date.now() - DAY) } } });
  if ((await tx.locationChange.count({ where: { userId } })) >= LOCATION_CHANGES_PER_DAY) {
    const message = `You can change your location ${LOCATION_CHANGES_PER_DAY} times in 24 hours. Try again later.`;
    throw new HttpError(429, 'LOCATION_CHANGE_LIMIT', message);
  }
  await tx.locationChange.create({ data: { userId } });
}

/** The only owner fields other people may see. Add to it deliberately. */
async function publicProfile(p: OwnerProfile & { locality: Locality | null }) {
  const avatarId = await approvedAvatarId(p.userId);
  return {
    id: p.userId,
    displayName: p.displayName,
    bio: p.bio,
    ...(avatarId ? { avatarId } : {}),
    ...(p.showLocation && p.locality ? toPlace(p.locality) : {}),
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
      profile: { include: { locality: true } },
      roles: { select: { role: true } },
    },
  });
  if (!profile) throw new Error(`Owner ${userId} has no profile`);
  // `locality` is taken out here because the record holds coordinates; only its description goes out.
  const { userId: _, createdAt, updatedAt, locality, ...settings } = profile;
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
    location: locality && toPlace(locality),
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
      if (input.localityId && input.localityId !== before.localityId) await recordLocationChange(tx, userId, input.localityId);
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

  // Needs the current password, so a device left signed in cannot take the account over.
  router.post('/me/password', passwordLimit, requireAuth, async (req, res) => {
    const { currentPassword, newPassword } = parse(changePasswordSchema, req.body);
    const { id: userId, email } = req.user!;
    const { passwordHash } = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { passwordHash: true } });
    if (!(await verifyPassword(currentPassword, passwordHash))) throw new HttpError(403, 'INVALID_PASSWORD', 'The current password is incorrect.');
    if (newPassword === currentPassword) {
      const fields = [{ path: 'newPassword', message: 'Choose a different password.' }];
      throw new HttpError(400, 'VALIDATION_ERROR', 'Please review the submitted information.', fields);
    }
    const next = await hashPassword(newPassword);
    await prisma.$transaction(async (tx) => {
      // Matching the checked hash means a reset or another change in between cancels this one.
      const { count } = await tx.user.updateMany({ where: { id: userId, passwordHash }, data: { passwordHash: next } });
      if (!count) throw new HttpError(409, 'ACCOUNT_CHANGED', 'Your account changed. Please sign in again and retry.');
      await tx.session.deleteMany({ where: { userId } });
      await tx.authToken.updateMany({ where: { userId, purpose: 'PASSWORD_RESET', usedAt: null }, data: { usedAt: new Date() } });
      await audit(tx, { actorId: userId, action: 'account.password_changed', targetType: 'user', targetId: userId });
      const forgot = `${process.env.WEB_ORIGIN ?? 'http://localhost:5173'}/forgot-password`;
      await sendEmail(email, 'Your password was changed', `If this was not you, reset your password now: ${forgot}`, tx);
    });
    // This device gets a fresh session. Every other one has been signed out.
    await startSession(res, userId, next);
    res.json({ data: { message: 'Your password has been changed.' } });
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
