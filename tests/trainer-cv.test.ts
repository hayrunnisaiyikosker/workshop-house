import { describe, it, expect } from 'vitest';
import { app } from '../src/app.js';
import { query } from '../src/db/pool.js';
import { extractCsrf, loginAgent } from './helpers/csrf.js';

describe('trainer CV upload', () => {
  it('accepts a PDF only, and keeps it private', async () => {
    const { rows } = await query<{ id: string }>("SELECT id FROM users WHERE email = 'alice.trainer@workshophouse.test'");
    const url = `/users/${rows[0]!.id}/cv`;
    const alice = await loginAgent(app, 'alice.trainer@workshophouse.test');
    const send = async (content: string) => {
      const token = extractCsrf((await alice.get('/trainer/profile')).text);
      return alice.post('/trainer/profile/cv').field('_csrf', token).attach('cv', Buffer.from(content), 'cv.pdf');
    };

    await send('<html>not a pdf</html>');
    expect((await alice.get(url)).status).toBe(404);

    expect((await send('%PDF-1.4 test')).status).toBe(302);
    expect((await alice.get(url)).status).toBe(200);

    const bob = await loginAgent(app, 'bob.trainer@workshophouse.test');
    expect((await bob.get(url)).status).toBe(404);
    const coordinator = await loginAgent(app, 'coordinator@workshophouse.test');
    expect((await coordinator.get(url)).status).toBe(200);
  });
});
