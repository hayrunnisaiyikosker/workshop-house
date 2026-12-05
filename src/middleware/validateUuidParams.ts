import type { Request, Response, NextFunction } from 'express';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Use with router.param('id', uuidParam). Invalid ids get the normal 404.
export function uuidParam(
  req: Request,
  res: Response,
  next: NextFunction,
  value: string
): void {
  if (UUID_RE.test(value)) {
    next();
    return;
  }
  res.status(404);
  if (req.accepts('html')) {
    res.render('pages/error.njk', {
      pageTitle: '404 Not Found - Workshop House',
      statusCode: 404,
      title: 'Page Not Found',
      message: 'The requested page could not be found.',
    });
    return;
  }
  res.json({ error: 'Not Found', statusCode: 404 });
}