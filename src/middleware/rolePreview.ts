import { Router, type Request, type Response, type NextFunction } from 'express';
import { audit } from '../services/admin.js';

declare module 'express-session' {
  interface SessionData {
    viewAs?: 'learner' | 'trainer';
  }
}

export const previewRouter = Router();

previewRouter.post('/', async (req: Request, res: Response) => {
  const role = req.body.role;
  if (req.currentUser?.role !== 'coordinator' || (role !== 'learner' && role !== 'trainer')) {
    res.status(403).type('text').send('Forbidden');
    return;
  }
  req.session.viewAs = role;
  await audit(req.currentUser.id, 'role_preview_start', role);
  res.redirect('/home');
});

previewRouter.post('/exit', async (req: Request, res: Response) => {
  if (req.session.viewAs && req.currentUser) {
    await audit(req.currentUser.id, 'role_preview_end', req.session.viewAs);
    delete req.session.viewAs;
  }
  res.redirect('/dashboard');
});

/** Shows the site as another role would see it, without changing anything. */
export function applyRolePreview(req: Request, res: Response, next: NextFunction) {
  const role = req.session.viewAs;
  if (!role || req.currentUser?.role !== 'coordinator') return next();
  if (req.path === '/preview/exit' || req.path === '/auth/logout') return next();
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    req.session.flashError = 'Role preview is read-only. Exit the preview to make changes.';
    return res.redirect('/home');
  }
  req.currentUser = { ...req.currentUser, role };
  res.locals['currentUser'] = req.currentUser;
  res.locals['previewRole'] = role;
  next();
}
