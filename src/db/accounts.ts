// Account commands for going live. Passwords are never typed here or printed.
import { pool, query } from './pool.js';
import argon2 from 'argon2';
import crypto from 'node:crypto';
import { createAccountLink, createInvitedUser } from '../services/account-links.js';

const [command, email, ...name] = process.argv.slice(2);
const base = process.env['APP_URL'] || 'http://localhost:3000';

async function main() {
  if (command === 'coordinator' && email) {
    const found = await query<{ id: string; role: string }>('SELECT id, role FROM users WHERE LOWER(email) = LOWER($1)', [email]);
    let id = found.rows[0]?.id;
    if (found.rows[0] && found.rows[0].role !== 'coordinator') {
      throw new Error('That email belongs to another kind of account. Use a different email.');
    }
    id ??= (await createInvitedUser(name.join(' ') || 'Coordinator', email, 'coordinator'))!;
    console.log(`Open this link once to set the password:\n${base}${await createAccountLink(id)}`);
  } else if (command === 'disable-demo') {
    const own = await query(
      `SELECT 1 FROM users u JOIN user_roles r ON r.user_id = u.id AND r.role = 'coordinator'
       WHERE u.email NOT LIKE '%@workshophouse.test'`
    );
    if (own.rows.length === 0) throw new Error('Create your own coordinator first: npm run account -- coordinator you@example.com "Your Name"');
    const demo = await query<{ id: string }>("SELECT id FROM users WHERE email LIKE '%@workshophouse.test'");
    for (const row of demo.rows) {
      await query('UPDATE users SET password_hash = $2 WHERE id = $1', [row.id, await argon2.hash(crypto.randomBytes(32).toString('hex'))]);
      await query("DELETE FROM session WHERE sess->>'userId' = $1", [row.id]);
    }
    console.log(`Disabled ${demo.rows.length} demo account(s). Their bookings and sessions are kept.`);
  } else {
    console.log('Usage: npm run account -- coordinator <email> <name> | npm run account -- disable-demo');
  }
}

main()
  .catch((err: Error) => { console.error(err.message); process.exitCode = 1; })
  .finally(() => pool.end());
