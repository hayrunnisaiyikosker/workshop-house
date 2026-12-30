import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { query } from '../src/db/pool.js';
import { readIdToken, resolveGoogleUser } from '../src/services/google.js';

const token = (claims: object) => `x.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.y`;

describe('Google sign-in', () => {
  process.env['GOOGLE_CLIENT_ID'] = 'test-client';
  process.env['GOOGLE_CLIENT_SECRET'] = 'test-secret';
  afterAll(async () => {
    delete process.env['GOOGLE_CLIENT_ID'];
    delete process.env['GOOGLE_CLIENT_SECRET'];
    await query("DELETE FROM users WHERE email = 'new.google@example.test'");
  });

  const good = { iss: 'https://accounts.google.com', aud: 'test-client', nonce: 'n', exp: Date.now() / 1000 + 60, email_verified: true, sub: '42', email: 'a@example.test' };

  it('rejects tokens meant for someone else or unverified', () => {
    expect(readIdToken(token(good), 'n')?.sub).toBe('42');
    expect(readIdToken(token({ ...good, aud: 'other' }), 'n')).toBeNull();
    expect(readIdToken(token(good), 'different')).toBeNull();
    expect(readIdToken(token({ ...good, email_verified: false }), 'n')).toBeNull();
  });

  it('does not take over an existing account by email, but creates new learners', async () => {
    const taken = await resolveGoogleUser({ sub: '1', email: 'coordinator@workshophouse.test', name: 'X' });
    expect('error' in taken).toBe(true);
    const fresh = await resolveGoogleUser({ sub: '2', email: 'new.google@example.test', name: 'New Person' });
    expect('userId' in fresh).toBe(true);
  });

  it('refuses a callback with the wrong state', async () => {
    const agent = request.agent(app);
    const start = await agent.get('/auth/google');
    expect(start.headers['location']).toContain('code_challenge_method=S256');
    const res = await agent.get('/auth/google/callback?code=abc&state=wrong');
    expect(res.headers['location']).toBe('/auth/login');
  });
});
