import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function ensureCsrfToken(req: Request): string {
  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  }
  return req.session.csrfToken;
}

export function rotateCsrfToken(req: Request): string {
  req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  return req.session.csrfToken;
}

function tokensMatch(expected: string, actual: string): boolean {
  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(actual, 'utf8');
  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export function csrfProtection(req: Request, res: Response, next: NextFunction): void {
  const sessionToken = ensureCsrfToken(req);
  res.locals['csrfToken'] = sessionToken;

  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  const bodyToken =
    req.body && typeof req.body === 'object' && typeof (req.body as Record<string, unknown>)['_csrf'] === 'string'
      ? ((req.body as Record<string, unknown>)['_csrf'] as string)
      : undefined;
  const headerToken = req.get('x-csrf-token');
  const submittedToken = bodyToken ?? headerToken;

  if (!submittedToken || !tokensMatch(sessionToken, submittedToken)) {
    res.status(403);
    if (req.accepts('html') && !req.is('application/json')) {
      res.render('pages/error.njk', {
        pageTitle: '403 Forbidden - Workshop House',
        statusCode: 403,
        title: 'Forbidden',
        message: 'Invalid or missing security token. Please refresh the page and try again.',
      });
      return;
    }
    res.json({ error: 'Invalid or missing CSRF token', statusCode: 403 });
    return;
  }

  next();
}
