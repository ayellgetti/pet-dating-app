import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../../db';
import { HttpError } from '../../lib/http';
import { newToken, sha256 } from '../../lib/security';

export const SESSION_COOKIE = 'pet_session';
const SESSION_DAYS = 30;

export type SessionUser = { id: string; email: string; status: string };
declare global {
  namespace Express {
    interface Request {
      user?: SessionUser;
    }
  }
}

function readCookie(req: Request, name: string): string | undefined {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    // Not URL-decoded: our tokens never need it, and a damaged value would throw.
    if (k === name) return v.join('=');
  }
}

/** `passwordHash` is the hash the caller just checked. If it changed since, no session is created. */
export async function startSession(res: Response, userId: string, passwordHash: string) {
  const token = newToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await prisma.$transaction(async (tx) => {
    // The row lock waits for an in-flight password reset, then re-checks the hash.
    const unchanged = await tx.$queryRaw<unknown[]>`
      SELECT 1 FROM users WHERE id = ${userId}::uuid AND password_hash = ${passwordHash} FOR UPDATE`;
    if (!unchanged.length) throw new HttpError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
    await tx.session.create({ data: { userId, tokenHash: sha256(token), expiresAt } });
  });
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV !== 'development',
    path: '/',
    expires: expiresAt,
  });
}

export async function endSession(req: Request, res: Response) {
  const token = readCookie(req, SESSION_COOKIE);
  if (token) await prisma.session.deleteMany({ where: { tokenHash: sha256(token) } });
  res.clearCookie(SESSION_COOKIE, { path: '/' });
}

/** For writes. Use after requireAuth. */
export function requireEditable(req: Request, _res: Response, next: NextFunction) {
  if (req.user!.status === 'ACTIVE' || req.user!.status === 'RESTRICTED') return next();
  next(new HttpError(403, 'ACCOUNT_NOT_EDITABLE', 'Verify your email to make changes. Accounts awaiting deletion cannot be edited.'));
}

/** Loads the signed-in user from the session cookie. Suspended and deleted accounts get no session. */
export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const token = readCookie(req, SESSION_COOKIE);
  const session = token
    ? await prisma.session.findUnique({
        where: { tokenHash: sha256(token) },
        include: { user: { select: { id: true, email: true, status: true } } },
      })
    : null;
  if (!session || session.expiresAt <= new Date() || ['SUSPENDED', 'DELETED'].includes(session.user.status)) {
    return next(new HttpError(401, 'UNAUTHENTICATED', 'Please sign in.'));
  }
  req.user = session.user;
  next();
}
