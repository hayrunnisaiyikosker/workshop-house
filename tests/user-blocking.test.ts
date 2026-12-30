import { describe, it, expect } from 'vitest';
import { authenticateUser, getUserById } from '../src/services/auth.js';
import { setBlocked } from '../src/services/admin.js';
import { query } from '../src/db/pool.js';
import { isCommonPassword } from '../src/validation/password.js';

describe('account blocking and weak passwords', () => {
  it('stops a blocked account signing in, until unblocked', async () => {
    const email = 'diana.learner@workshophouse.test';
    const { rows } = await query<{ id: string }>('SELECT id FROM users WHERE email = $1', [email]);
    const id = rows[0]!.id;
    await setBlocked(id, true);
    expect(await authenticateUser({ email, password: 'Password123!' })).toBeNull();
    expect(await getUserById(id)).toBeNull();
    await setBlocked(id, false);
    expect(await getUserById(id)).not.toBeNull();
  });

  it('rejects common passwords only', () => {
    expect(isCommonPassword('Password123!')).toBe(true);
    expect(isCommonPassword('Maple-river-42')).toBe(false);
  });
});
