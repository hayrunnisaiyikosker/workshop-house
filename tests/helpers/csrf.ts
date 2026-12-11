import request from 'supertest';
import type { Application } from 'express';

export function extractCsrf(html: string): string {
  const m = html.match(/name="_csrf"\s+value="([a-f0-9]+)"/i);
  if (!m) throw new Error('CSRF token not found in HTML');
  return m[1]!;
}

export async function loginAgent(app: Application, email: string, password = 'Password123!') {
  const agent = request.agent(app);
  const page = await agent.get('/auth/login');
  const res = await agent
    .post('/auth/login')
    .type('form')
    .send({ _csrf: extractCsrf(page.text), email, password });
  if (res.status !== 302) throw new Error(`Login failed for ${email}: ${res.status}`);
  return agent;
}

export async function postWithCsrf(
  agent: ReturnType<typeof request.agent>,
  pageUrl: string,
  postUrl: string,
  body: Record<string, string>
) {
  const page = await agent.get(pageUrl);
  return agent.post(postUrl).type('form').send({ ...body, _csrf: extractCsrf(page.text) });
}