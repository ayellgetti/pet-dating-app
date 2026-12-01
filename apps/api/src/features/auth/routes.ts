import {
  CONSENT_VERSION,
  emailOnlySchema,
  isAdult,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from '@pet/types';
import { Router } from 'express';
import { prisma } from '../../db';
import type { AuthTokenPurpose, Prisma } from '../../generated/prisma/client';
import { HttpError, parse, rateLimit } from '../../lib/http';
import { DUMMY_PASSWORD_HASH, hashPassword, newToken, sha256, verifyPassword } from '../../lib/security';
import { audit } from '../audit/audit';
import { sendEmail } from '../email/outbox';
import { loadMe } from '../owners/routes';
import { endSession, startSession } from './session';

const HOUR = 3_600_000;
const webOrigin = () => process.env.WEB_ORIGIN ?? 'http://localhost:5173';
const CHECK_EMAIL = { message: 'If the details are valid, we have sent an email with next steps.' };
const READY = { message: 'If the details are valid, your account is ready. Log in with your email and password.', verified: true };

/**
 * Skips email verification, for working locally. Nobody proves they own the address, so it is refused
 * anywhere but development: the server does not start with it, and no account is made.
 */
export function autoVerifyEmail() {
  if (process.env.AUTO_VERIFY_EMAIL !== 'true') return false;
  if (process.env.NODE_ENV !== 'development') throw new Error('AUTO_VERIFY_EMAIL=true works only with NODE_ENV=development.');
  return true;
}

async function issueToken(userId: string, purpose: AuthTokenPurpose, ttlMs: number, db: Prisma.TransactionClient = prisma) {
  const token = newToken();
  await db.authToken.create({
    data: { userId, purpose, tokenHash: sha256(token), expiresAt: new Date(Date.now() + ttlMs) },
  });
  return token;
}

const invalidToken = () => new HttpError(400, 'INVALID_TOKEN', 'This link is invalid or has expired.');

/** Looks a token up without using it. */
async function findToken(token: string, purpose: AuthTokenPurpose) {
  const row = await prisma.authToken.findUnique({
    where: { tokenHash: sha256(token) },
    include: { user: { select: { passwordHash: true } } },
  });
  if (!row || row.purpose !== purpose || row.usedAt || row.expiresAt <= new Date()) throw invalidToken();
  return row;
}

/** Marks a token used exactly once. Concurrent requests with the same token cannot both succeed. */
async function useToken(tx: Prisma.TransactionClient, id: string) {
  const { count } = await tx.authToken.updateMany({ where: { id, usedAt: null }, data: { usedAt: new Date() } });
  if (!count) throw invalidToken();
}

async function markEmailVerified(tx: Prisma.TransactionClient, userId: string) {
  await tx.user.updateMany({ where: { id: userId, emailVerifiedAt: null }, data: { emailVerifiedAt: new Date() } });
  const { count } = await tx.user.updateMany({ where: { id: userId, status: 'PENDING_VERIFICATION' }, data: { status: 'ACTIVE' } });
  if (count) await audit(tx, { actorId: userId, action: 'account.activated', targetType: 'user', targetId: userId });
}

/** Built per app so each app instance has its own rate-limit window. */
export function createAuthRouter() {
  const authRouter = Router();
  const authLimit = rateLimit(10, 60_000);

  authRouter.post('/auth/register', authLimit, async (req, res) => {
    const input = parse(registerSchema, req.body);
    if (!isAdult(input.dateOfBirth)) {
      throw new HttpError(403, 'AGE_REQUIREMENT', 'You must be 18 or older to create an account.');
    }
    const autoVerify = autoVerifyEmail();
    // One answer for new and already registered addresses.
    const answer = autoVerify ? READY : CHECK_EMAIL;

    // Hashed before the lookup so response time does not reveal registered emails.
    const passwordHash = await hashPassword(input.password);
    const existing = await prisma.user.findUnique({ where: { email: input.email }, select: { id: true } });
    if (existing) {
      // Same response as a new signup so the endpoint does not reveal which emails are registered.
      await sendEmail(input.email, 'Someone tried to sign up with your email', 'If this was you, sign in or reset your password instead.');
      res.status(202).json({ data: answer });
      return;
    }

    // Account, token and email commit together, so a failure leaves nothing half-made.
    await prisma
      .$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            email: input.email,
            passwordHash,
            dateOfBirth: new Date(`${input.dateOfBirth}T00:00:00Z`),
            adultConfirmedAt: new Date(),
            ...(autoVerify ? { status: 'ACTIVE' as const, emailVerifiedAt: new Date() } : {}),
            profile: { create: { displayName: input.displayName } },
            consents: {
              create: (['TERMS', 'PRIVACY', 'COMMUNITY_RULES'] as const).map((type) => ({ type, version: CONSENT_VERSION, method: 'checkbox' })),
            },
          },
        });
        if (autoVerify) {
          // Marked in the log, so these accounts can be told from ones that proved their address.
          await audit(tx, { actorId: user.id, action: 'account.activated', targetType: 'user', targetId: user.id, metadata: { auto: true } });
          return;
        }
        const token = await issueToken(user.id, 'EMAIL_VERIFICATION', 24 * HOUR, tx);
        await sendEmail(
          input.email,
          'Verify your email',
          `Open this link and enter your password to verify your email: ${webOrigin()}/verify-email?token=${token}\nIf you did not sign up, ignore this email.`,
          tx,
        );
      })
      // Two signups racing on one email: the loser gets the same generic answer.
      .catch((err: { code?: string }) => (err.code === 'P2002' ? null : Promise.reject(err)));
    res.status(202).json({ data: answer });
  });

  authRouter.post('/auth/login', authLimit, async (req, res) => {
    const { email, password } = parse(loginSchema, req.body);
    const user = await prisma.user.findUnique({ where: { email }, select: { id: true, passwordHash: true, status: true } });
    const ok = await verifyPassword(password, user?.passwordHash ?? DUMMY_PASSWORD_HASH);
    if (!user || !ok) throw new HttpError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
    if (user.status === 'SUSPENDED' || user.status === 'DELETED') {
      throw new HttpError(403, 'ACCOUNT_UNAVAILABLE', 'This account cannot sign in. Contact support for help.');
    }
    await startSession(res, user.id, user.passwordHash);
    res.json({ data: await loadMe(user.id) });
  });

  authRouter.post('/auth/logout', async (req, res) => {
    await endSession(req, res);
    res.status(204).end();
  });

  authRouter.post('/auth/verify-email', authLimit, async (req, res) => {
    const { token, password } = parse(verifyEmailSchema, req.body);
    const row = await findToken(token, 'EMAIL_VERIFICATION');
    // The link alone is not enough: otherwise a stranger could sign up with your email and have you activate it.
    if (!(await verifyPassword(password, row.user.passwordHash))) {
      throw new HttpError(401, 'INVALID_CREDENTIALS', 'The password is incorrect.');
    }
    await prisma.$transaction(async (tx) => {
      await useToken(tx, row.id);
      await markEmailVerified(tx, row.userId);
    });
    res.json({ data: { message: 'Your email is verified.' } });
  });

  authRouter.post('/auth/forgot-password', authLimit, async (req, res) => {
    const { email } = parse(emailOnlySchema, req.body);
    const user = await prisma.user.findUnique({ where: { email }, select: { id: true, status: true } });
    if (user && user.status !== 'DELETED') {
      const token = await issueToken(user.id, 'PASSWORD_RESET', HOUR);
      await sendEmail(email, 'Reset your password', `Open this link within 1 hour to reset your password: ${webOrigin()}/reset-password?token=${token}`);
    }
    res.status(202).json({ data: CHECK_EMAIL });
  });

  authRouter.post('/auth/reset-password', authLimit, async (req, res) => {
    const { token, password } = parse(resetPasswordSchema, req.body);
    const { id, userId } = await findToken(token, 'PASSWORD_RESET');
    const passwordHash = await hashPassword(password);
    await prisma.$transaction(async (tx) => {
      // First, so the user row is locked: a second reset or a sign-in waits until this one commits.
      await tx.user.update({ where: { id: userId }, data: { passwordHash } });
      await useToken(tx, id);
      await tx.authToken.updateMany({ where: { userId, purpose: 'PASSWORD_RESET', usedAt: null }, data: { usedAt: new Date() } });
      // The reset link was delivered to this address, which proves ownership of it.
      await markEmailVerified(tx, userId);
      await tx.session.deleteMany({ where: { userId } });
    });
    res.json({ data: { message: 'Your password has been reset. Please sign in.' } });
  });

  return authRouter;
}
