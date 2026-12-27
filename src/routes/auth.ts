import { Router, type Request, type Response } from 'express';
import { loginSchema } from '../validation/auth.js';
import { authenticateUser } from '../services/auth.js';
import { formatZodErrors } from '../a11y/errors.js';
import { rotateCsrfToken } from '../middleware/csrf.js';
import { registerSchema } from '../validation/account.js';
import { registerLearner } from '../services/account.js';

export const authRouter = Router();

authRouter.get('/login', (req: Request, res: Response) => {
  if (req.currentUser) {
    return res.redirect('/home');
  }
  res.render('pages/login.njk', {
    pageTitle: 'Sign In - Workshop House',
    values: {},
  });
});

authRouter.post('/login', async (req: Request, res: Response) => {
  const parseResult = loginSchema.safeParse(req.body);

  if (!parseResult.success) {
    const errors = formatZodErrors(parseResult.error);
    res.status(422);
    return res.render('pages/login.njk', {
      pageTitle: 'Sign In - Workshop House',
      values: { email: typeof req.body.email === 'string' ? req.body.email : '' },
      errors,
    });
  }

  const user = await authenticateUser(parseResult.data);
  if (!user) {
    res.status(422);
    return res.render('pages/login.njk', {
      pageTitle: 'Sign In - Workshop House',
      values: { email: parseResult.data.email },
      errors: {
        summary: [
          {
            field: 'password',
            id: 'password-error',
            message: 'Invalid email or password. Please verify your credentials.',
          },
        ],
        byField: {
          password: {
            field: 'password',
            id: 'password-error',
            message: 'Invalid email or password.',
          },
        },
      },
    });
  }

   // Regenerate session to prevent session fixation
  req.session.regenerate((err) => {
    if (err) {
      console.error('Session regenerate error:', err);
      res.status(500);
      return res.render('pages/login.njk', {
        pageTitle: 'Sign In - Workshop House',
        values: { email: parseResult.data.email },
      });
    }
    req.session.userId = user.id;
    req.session.welcomeToast = `Welcome back, ${user.name}!`;
    rotateCsrfToken(req);
    req.session.save((saveErr) => {
      if (saveErr) {
        console.error('Session save error:', saveErr);
      }
      res.redirect('/home');
    });
  });
});

authRouter.post('/logout', (req: Request, res: Response) => {
  req.session.destroy((err) => {
    if (err) {
      console.error('Session destroy error:', err);
    }
    res.clearCookie('connect.sid');
    res.redirect('/auth/login');
  });
});

authRouter.get('/register', (req: Request, res: Response) => {
  if (req.currentUser) {
    return res.redirect('/home');
  }
  res.render('pages/register.njk', { pageTitle: 'Create Account - Workshop House', values: {} });
});

authRouter.post('/register', async (req: Request, res: Response, next) => {
  const values = { name: String(req.body.name ?? ''), email: String(req.body.email ?? '') };
  const fail = (errors: unknown) =>
    res.status(422).render('pages/register.njk', {
      pageTitle: 'Create Account - Workshop House',
      values,
      errors,
    });

  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) return fail(formatZodErrors(parsed.error));

  const user = await registerLearner(parsed.data);
  if (!user) {
    const error = {
      field: 'email',
      id: 'email-error',
      message: 'An account with this email already exists. Sign in instead.',
    };
    return fail({ summary: [error], byField: { email: error } });
  }

  // Regenerate session to prevent session fixation
  req.session.regenerate((err) => {
    if (err) return next(err);
    req.session.userId = user.id;
    req.session.welcomeToast = `Account created. Welcome, ${user.name}!`;
    rotateCsrfToken(req);
    req.session.save((saveErr) => (saveErr ? next(saveErr) : res.redirect('/sessions')));
  });
});
