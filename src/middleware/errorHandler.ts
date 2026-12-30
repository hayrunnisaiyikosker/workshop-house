import { randomUUID } from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';

export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  // The details stay in the server log; the visitor only gets a reference to quote
  const ref = randomUUID().slice(0, 8);
  console.error(`[error ${ref}] ${req.method} ${req.path.replace(/(set-password\/).+/, '$1***')}`, err);

  const thrown = (err as Error & { status?: number }).status;
  const statusCode = res.statusCode >= 400 ? res.statusCode : thrown && thrown >= 400 && thrown < 500 ? thrown : 500;
  const [title, message] =
    statusCode === 404
      ? ['Page Not Found', 'We could not find that page.']
      : statusCode === 413
        ? ['That is too large', 'Please choose a smaller file or shorten the text, then try again.']
        : statusCode < 500
          ? ['We could not read that', 'Please go back, check the form and try again.']
          : ['Something went wrong', `Sorry, this is on our side. Please try again. Reference: ${ref}`];
  res.status(statusCode);

  if (req.accepts('html')) {
    res.render('pages/error.njk', {
      pageTitle: `${statusCode} Error - Workshop House`,
      statusCode,
      title,
      message,
    });
    return;
  }

  res.json({
    error: statusCode >= 500 ? 'Internal Server Error' : title,
    reference: ref,
    statusCode,
  });
}
