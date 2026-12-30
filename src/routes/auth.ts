import { COMMON_PASSWORD_MESSAGE, isCommonPassword } from '../validation/password.js';
import { authorizeUrl, exchangeCode, googleEnabled, newFlow, resolveGoogleUser } from '../services/google.js';
import { findLink, setPasswordFromLink } from '../services/account-links.js';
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

authRouter.all('/set-password/:token', async (req: Request, res: Response) => {
  const token = req.params['token'] as string;
  const link = await findLink(token);
  let error = '';
  if (link && req.method === 'POST') {
    const password = String(req.body.password ?? '');
    if (password.length < 8 || password.length > 128) error = 'Use between 8 and 128 characters.';
    else if (isCommonPassword(password)) error = COMMON_PASSWORD_MESSAGE;
    else if (password !== req.body.confirm_password) error = 'Passwords do not match.';
    else if (await setPasswordFromLink(token, password)) {
      req.session.regenerate(() => {
        req.session.flashSuccess = 'Password saved. Sign in with your new password.';
        req.session.save(() => res.redirect('/auth/login'));
      });
      return;
    }
  }
  res.status(link ? 200 : 410).render('pages/set-password.njk', {
    pageTitle: 'Set your password - Workshop House',
    email: link?.email,
    error,
  });
});

authRouter.get('/google', (req: Request, res: Response) => {
  if (!googleEnabled()) return res.redirect('/auth/login');
  req.session.google = newFlow();
  res.redirect(authorizeUrl(req.session.google));
});

authRouter.get('/google/callback', async (req: Request, res: Response, next) => {
  const flow = req.session.google;
  delete req.session.google; // each sign-in attempt works once
  const signedInId = req.currentUser?.id;
  const back = (message: string) => {
    req.session.flashError = message;
    res.redirect(signedInId ? '/profile' : '/auth/login');
  };
  const code = req.query['code'];
  if (!googleEnabled() || !flow || req.query['state'] !== flow.state || typeof code !== 'string') {
    return back('Google sign-in was not completed. Please try again.');
  }
  const profile = await exchangeCode(code, flow).catch(() => null);
  if (!profile) return back('We could not confirm your Google account. Please try again.');
  const result = await resolveGoogleUser(profile, signedInId);
  if ('error' in result) return back(result.error);
  req.session.regenerate((err) => {
    if (err) return next(err);
    req.session.userId = result.userId;
    req.session.flashSuccess = signedInId ? 'Google is now connected to your account.' : 'You are signed in with Google.';
    rotateCsrfToken(req);
    req.session.save((saveErr) => (saveErr ? next(saveErr) : res.redirect(signedInId ? '/profile' : '/home')));
  });
});
