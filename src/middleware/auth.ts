import { hasPhoto } from '../services/photos.js';
import { getRoles } from '../services/roles.js';
import type { Request, Response, NextFunction } from 'express';
import { getUserById, type AuthenticatedUser } from '../services/auth.js';

declare module 'express-session' {
  interface SessionData {
    userId?: string;
    flashSuccess?: string;
    flashError?: string;
    welcomeToast?: string;
    accountLink?: string;
    activeRole?: AuthenticatedUser['role'];
    csrfToken?: string;
    google?: { state: string; nonce: string; verifier: string };
  }
}

declare global {
  namespace Express {
    interface Request {
      currentUser?: AuthenticatedUser;
    }
  }
}

export async function populateUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  // Flash messages handling
  if (req.session.flashSuccess) {
    res.locals['flashSuccess'] = req.session.flashSuccess;
    delete req.session.flashSuccess;
  }
  if (req.session.flashError) {
    res.locals['flashError'] = req.session.flashError;
    delete req.session.flashError;
  }
  if (req.session.welcomeToast) {
    res.locals['welcomeToast'] = req.session.welcomeToast;
    delete req.session.welcomeToast;
  }

  const userId = req.session.userId;
  if (!userId) {
    res.locals['currentUser'] = null;
    return next();
  }

  try {
    const user = await getUserById(userId);
    if (user) {
      // Roles are re-read on every request, so a revoked role stops working at once
      const roles = await getRoles(user.id);
      const chosen = req.session.activeRole;
      const role = chosen && roles.includes(chosen) ? chosen : user.role;
      req.currentUser = { ...user, role, roles, hasPhoto: await hasPhoto(user.id) };
      res.locals['currentUser'] = req.currentUser;
    } else {
      delete req.session.userId;
      res.locals['currentUser'] = null;
    }
    next();
  } catch (err) {
    next(err);
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.currentUser) {
    req.session.flashError = 'You must be signed in to access this page.';
    return res.redirect('/auth/login');
  }
  next();
}
