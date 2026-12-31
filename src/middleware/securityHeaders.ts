import type { Request, Response, NextFunction } from 'express';

import crypto from 'node:crypto';

export function securityHeaders(req: Request, res: Response, next: NextFunction): void {
  // Only our own script files, plus inline scripts carrying this request's nonce
  const nonce = crypto.randomBytes(16).toString('base64');
  res.locals['cspNonce'] = nonce;
  // The camera is allowed only on the trainer's check-in page, for QR scanning
  const camera = /^\/trainer\/sessions\/[^/]+\/checkin\/?$/i.test(req.path) ? '(self)' : '()';
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': `camera=${camera}, microphone=(), geolocation=()`,
    'Content-Security-Policy': `script-src 'self' 'nonce-${nonce}'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'`,
  });
  if (req.secure) res.set('Strict-Transport-Security', 'max-age=31536000');
  // Account links are secrets and must not leak through the referrer
  if (req.path.startsWith('/auth/set-password/')) res.set('Referrer-Policy', 'no-referrer');
  next();
}
