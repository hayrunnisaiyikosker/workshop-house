import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool, query } from '../src/db/pool.js';
import { seed } from '../src/db/seed.js';

async function getCsrfToken(agent: ReturnType<typeof request.agent>, url: string): Promise<string> {
  const res = await agent.get(url);
  const match = res.text.match(/name="_csrf" value="([^"]+)"/);
  return match ? match[1] : '';
}

describe('Phase 3: User Preferences & Accessibility Settings', () => {
  let learnerAgent: ReturnType<typeof request.agent>;
  let learnerId: string;

  beforeAll(async () => {
    await seed();

    const uRes = await query<{ id: string }>(
      "SELECT id FROM users WHERE email = 'charlie.learner@workshophouse.test'"
    );
    learnerId = uRes.rows[0]!.id;

    learnerAgent = request.agent(app);
    const loginToken = await getCsrfToken(learnerAgent, '/auth/login');
    await learnerAgent
      .post('/auth/login')
      .send({ _csrf: loginToken, email: 'charlie.learner@workshophouse.test', password: 'Password123!' });
  });

  afterAll(async () => {
    await pool.end();
  });

  it('Renders preferences page with current options', async () => {
    const res = await learnerAgent.get('/preferences');
    expect(res.status).toBe(200);
    expect(res.text).toContain('User Accessibility & Display Preferences');
    expect(res.text).toContain('name="text_scale"');
    expect(res.text).toContain('name="high_contrast"');
    expect(res.text).toContain('name="shortcuts_enabled"');
  });

  it('Saves updated accessibility preferences and reflects them in layout data attributes', async () => {
    const prefsToken = await getCsrfToken(learnerAgent, '/preferences');
    const postRes = await learnerAgent.post('/preferences').send({
      _csrf: prefsToken,
      text_scale: '150',
      high_contrast: 'true',
      reduced_motion: 'true',
      shortcuts_enabled: 'false',
    });

    expect(postRes.status).toBe(302);
    expect(postRes.header.location).toBe('/preferences');

    // Verify database record
    const dbCheck = await query<{
      text_scale: string;
      high_contrast: boolean;
      reduced_motion: boolean;
      shortcuts_enabled: boolean;
    }>('SELECT * FROM user_preferences WHERE user_id = $1', [learnerId]);

    expect(dbCheck.rows[0]!.text_scale).toBe('150');
    expect(dbCheck.rows[0]!.high_contrast).toBe(true);
    expect(dbCheck.rows[0]!.reduced_motion).toBe(true);
    expect(dbCheck.rows[0]!.shortcuts_enabled).toBe(false);

    // Verify rendered HTML attributes
    const pageRes = await learnerAgent.get('/preferences');
    expect(pageRes.status).toBe(200);
    expect(pageRes.text).toContain('data-text-scale="150"');
    expect(pageRes.text).toContain('data-high-contrast="true"');
    expect(pageRes.text).toContain('data-reduced-motion="true"');
    expect(pageRes.text).toContain('data-shortcuts-enabled="false"');
    expect(pageRes.text).not.toContain("shortcuts-dialog').showModal()");
  });

  it('Handles urlencoded form submission with only text_scale=150 (all checkboxes unchecked)', async () => {
    const prefsToken = await getCsrfToken(learnerAgent, '/preferences');
    const postRes = await learnerAgent
      .post('/preferences')
      .type('form')
      .send(`_csrf=${prefsToken}&text_scale=150`);

    expect(postRes.status).toBe(302);
    expect(postRes.header.location).toBe('/preferences');

    const dbCheck = await query<{
      text_scale: string;
      high_contrast: boolean;
      reduced_motion: boolean;
      shortcuts_enabled: boolean;
    }>('SELECT * FROM user_preferences WHERE user_id = $1', [learnerId]);

    expect(dbCheck.rows[0]!.text_scale).toBe('150');
    expect(dbCheck.rows[0]!.high_contrast).toBe(false);
    expect(dbCheck.rows[0]!.reduced_motion).toBe(false);
    expect(dbCheck.rows[0]!.shortcuts_enabled).toBe(false);

    const pageRes = await learnerAgent.get('/preferences');
    expect(pageRes.status).toBe(200);
    expect(pageRes.text).toContain('data-text-scale="150"');
    expect(pageRes.text).not.toContain("shortcuts-dialog').showModal()");
  });

  it('Handles urlencoded form submission with text_scale=125 and shortcuts_enabled=true and renders Shortcuts button', async () => {
    const prefsToken = await getCsrfToken(learnerAgent, '/preferences');
    const postRes = await learnerAgent
      .post('/preferences')
      .type('form')
      .send(`_csrf=${prefsToken}&text_scale=125&shortcuts_enabled=true`);

    expect(postRes.status).toBe(302);
    expect(postRes.header.location).toBe('/preferences');

    const dbCheck = await query<{
      text_scale: string;
      high_contrast: boolean;
      reduced_motion: boolean;
      shortcuts_enabled: boolean;
    }>('SELECT * FROM user_preferences WHERE user_id = $1', [learnerId]);

    expect(dbCheck.rows[0]!.text_scale).toBe('125');
    expect(dbCheck.rows[0]!.high_contrast).toBe(false);
    expect(dbCheck.rows[0]!.reduced_motion).toBe(false);
    expect(dbCheck.rows[0]!.shortcuts_enabled).toBe(true);

    const pageRes = await learnerAgent.get('/preferences');
    expect(pageRes.status).toBe(200);
    expect(pageRes.text).toContain('data-text-scale="125"');
    expect(pageRes.text).toContain('data-shortcuts-enabled="true"');
        expect(pageRes.text).toContain('data-open-dialog="shortcuts-dialog"');
  });

  it('Returns 422 for invalid text_scale=999', async () => {
    const prefsToken = await getCsrfToken(learnerAgent, '/preferences');
    const postRes = await learnerAgent
      .post('/preferences')
      .type('form')
      .send(`_csrf=${prefsToken}&text_scale=999`);

    expect(postRes.status).toBe(422);
  });

  it('Returns 422 for invalid high_contrast=banana and preserves selected text_scale', async () => {
    const prefsToken = await getCsrfToken(learnerAgent, '/preferences');
    const postRes = await learnerAgent
      .post('/preferences')
      .type('form')
      .send(`_csrf=${prefsToken}&text_scale=150&high_contrast=banana`);

    expect(postRes.status).toBe(422);
    expect(postRes.text).toContain('value="150" checked');
  });
});
