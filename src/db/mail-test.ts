// Sends one test message to check the SMTP settings: npm run mail:test -- you@example.com
import 'dotenv/config';
import { mailEnabled, sendMail } from '../services/mailer.js';

const to = process.argv[2];
if (!to || !mailEnabled()) {
  console.error(to ? 'Set SMTP_HOST and MAIL_FROM in .env first.' : 'Usage: npm run mail:test -- you@example.com');
  process.exit(1);
}
await sendMail(to, 'Workshop House test', 'E-mail settings work.');
console.log('Sent to', to);
