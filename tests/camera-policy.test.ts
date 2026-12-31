import { describe, it, expect } from 'vitest';
import type { Request, Response } from 'express';
import { securityHeaders } from '../src/middleware/securityHeaders.js';

function policyFor(path: string): string {
  let headers: Record<string, string> = {};
  const res = { locals: {}, set: (value: unknown) => { if (typeof value === 'object') headers = value as Record<string, string>; } };
  securityHeaders({ path, secure: false } as Request, res as unknown as Response, () => {});
  return headers['Permissions-Policy'] ?? '';
}

describe('camera permission', () => {
  it('is open only on the check-in page', () => {
    expect(policyFor('/trainer/sessions/abc/checkin')).toContain('camera=(self)');
    expect(policyFor('/trainer/sessions/abc/attendance')).toContain('camera=()');
    expect(policyFor('/')).toContain('camera=()');
  });
});
