import crypto from 'node:crypto';
import argon2 from 'argon2';
import { query } from '../db/pool.js';

export const googleEnabled = () => Boolean(process.env['GOOGLE_CLIENT_ID'] && process.env['GOOGLE_CLIENT_SECRET']);
const redirectUri = () => `${process.env['APP_URL'] || 'http://localhost:3000'}/auth/google/callback`;
const random = () => crypto.randomBytes(32).toString('base64url');

export interface GoogleFlow { state: string; nonce: string; verifier: string }
export const newFlow = (): GoogleFlow => ({ state: random(), nonce: random(), verifier: random() });

export function authorizeUrl(flow: GoogleFlow): string {
  const params = new URLSearchParams({
    client_id: process.env['GOOGLE_CLIENT_ID']!,
    redirect_uri: redirectUri(),
    response_type: 'code',
    scope: 'openid email profile',
    state: flow.state,
    nonce: flow.nonce,
    code_challenge: crypto.createHash('sha256').update(flow.verifier).digest('base64url'),
    code_challenge_method: 'S256',
    prompt: 'select_account',
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

export interface GoogleProfile { sub: string; email: string; name: string }

/** The ID token comes straight from Google over TLS, so its claims are checked without a signature check. */
export function readIdToken(idToken: string, nonce: string): GoogleProfile | null {
  try {
    const c = JSON.parse(Buffer.from(idToken.split('.')[1]!, 'base64url').toString('utf8'));
    const issued = c.iss === 'https://accounts.google.com' || c.iss === 'accounts.google.com';
    if (!issued || c.aud !== process.env['GOOGLE_CLIENT_ID'] || c.nonce !== nonce) return null;
    if (!(c.exp * 1000 > Date.now()) || c.email_verified !== true || !c.sub || !c.email) return null;
    return { sub: String(c.sub), email: String(c.email).toLowerCase(), name: String(c.name ?? '') };
  } catch {
    return null;
  }
}

export async function exchangeCode(code: string, flow: GoogleFlow): Promise<GoogleProfile | null> {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      code,
      client_id: process.env['GOOGLE_CLIENT_ID']!,
      client_secret: process.env['GOOGLE_CLIENT_SECRET']!,
      redirect_uri: redirectUri(),
      grant_type: 'authorization_code',
      code_verifier: flow.verifier,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    console.error('Google token exchange failed with status', res.status);
    return null;
  }
  const body = (await res.json()) as { id_token?: string };
  return body.id_token ? readIdToken(body.id_token, flow.nonce) : null;
}

export type GoogleResult = { userId: string } | { error: string };

/**
 * Signs in by Google's permanent user id. An existing password account is never joined
 * just because the email matches: its owner signs in first and then connects Google.
 */
export async function resolveGoogleUser(p: GoogleProfile, signedInId?: string): Promise<GoogleResult> {
  const linked = await query<{ id: string; blocked_at: Date | null }>('SELECT id, blocked_at FROM users WHERE google_sub = $1', [p.sub]);
  const owner = linked.rows[0];
  if (signedInId) {
    if (owner && owner.id !== signedInId) return { error: 'That Google account is already connected to another profile.' };
    await query('UPDATE users SET google_sub = $2 WHERE id = $1', [signedInId, p.sub]);
    return { userId: signedInId };
  }
  if (owner) return owner.blocked_at ? { error: 'We could not sign you in. Please contact the coordinator.' } : { userId: owner.id };
  const same = await query('SELECT 1 FROM users WHERE LOWER(email) = $1', [p.email]);
  if (same.rows.length > 0) {
    return { error: 'You already have an account with this email. Sign in with your password, then choose “Connect Google” on your profile.' };
  }
  const name = p.name.replace(/[^\p{L}\p{M} .'’-]/gu, '').trim().slice(0, 100) || 'New learner';
  const created = await query<{ id: string }>(
    "INSERT INTO users (name, email, password_hash, role, google_sub) VALUES ($1, $2, $3, 'learner', $4) RETURNING id",
    [name, p.email, await argon2.hash(random()), p.sub]
  );
  return { userId: created.rows[0]!.id };
}
