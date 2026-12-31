import nodemailer from 'nodemailer';

export const mailEnabled = () => Boolean(process.env['SMTP_HOST'] && process.env['MAIL_FROM']);

export async function sendMail(to: string, subject: string, text: string): Promise<void> {
  const port = Number(process.env['SMTP_PORT']) || 587;
  const user = process.env['SMTP_USER'];
  const transport = nodemailer.createTransport({
    host: process.env['SMTP_HOST'],
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    auth: user ? { user, pass: process.env['SMTP_PASS'] ?? '' } : undefined,
    connectionTimeout: 10_000,
    socketTimeout: 20_000,
  });
  await transport.sendMail({ from: process.env['MAIL_FROM'], to, subject, text });
}
