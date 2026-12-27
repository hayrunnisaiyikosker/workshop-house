import type { Request, Response, NextFunction } from 'express';

const attempts = new Map<string, { count: number; resetAt: number }>();

/** At most 10 sign-in or registration posts per IP in 15 minutes (single instance, in memory). */
export function limitAuthAttempts(req: Request, res: Response, next: NextFunction) {
  if (req.method !== 'POST' || req.path === '/logout') return next();
  const now = Date.now();
  const key = req.ip ?? 'unknown';
  let entry = attempts.get(key);
  if (!entry || entry.resetAt < now) {
    entry = { count: 0, resetAt: now + 15 * 60_000 };
    attempts.set(key, entry);
  }
  if (++entry.count > 10) {
    res.status(429).type('text').send('Too many attempts. Please try again in 15 minutes.');
    return;
  }
  next();
}
