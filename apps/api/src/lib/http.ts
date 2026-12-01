import type { ErrorRequestHandler, NextFunction, Request, Response } from 'express';
import { z } from 'zod';

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields?: { path: string; message: string }[],
  ) {
    super(message);
  }
}

export function parse<T extends z.ZodType>(schema: T, body: unknown): z.infer<T> {
  const result = schema.safeParse(body ?? {});
  if (!result.success) {
    const fields = result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
    throw new HttpError(400, 'VALIDATION_ERROR', 'Please review the submitted information.', fields);
  }
  return result.data;
}

export const notFound = () => new HttpError(404, 'NOT_FOUND', 'Not found.');

/** A malformed id is simply not found. */
export function uuidParam(value: unknown): string {
  const result = z.uuid().safeParse(value);
  if (!result.success) throw notFound();
  return result.data;
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message, fields: err.fields } });
    return;
  }
  // Express and its body parser mark errors caused by the request with a 4xx status.
  if (err?.status >= 400 && err.status < 500) {
    res.status(err.status).json({ error: { code: 'VALIDATION_ERROR', message: 'Please review the submitted information.' } });
    return;
  }
  console.error(err);
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.' } });
};

/**
 * Fixed-window limit per IP and route.
 * shortcut: in-process memory only protects one API instance, move to Redis before running more than one.
 */
export function rateLimit(max: number, windowMs: number) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req: Request, _res: Response, next: NextFunction) => {
    // The route pattern, not req.path: /auth/login, /AUTH/login and /auth/login/ share one window.
    const key = `${req.ip}:${req.route.path}`;
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      if (hits.size > 10_000) for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
      return next();
    }
    if (++entry.count > max) return next(new HttpError(429, 'RATE_LIMITED', 'Too many attempts. Please wait and try again.'));
    next();
  };
}

/** Blocks cross-site state changes: browsers send Origin on cross-site POST, PATCH and DELETE. */
export function sameOriginWrites(allowedOrigins: string[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const origin = req.get('origin');
    if (req.method === 'GET' || req.method === 'HEAD' || !origin || allowedOrigins.includes(origin)) return next();
    next(new HttpError(403, 'FORBIDDEN_ORIGIN', 'This request is not allowed.'));
  };
}
