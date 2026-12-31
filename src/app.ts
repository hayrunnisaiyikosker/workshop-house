import { securityHeaders } from './middleware/securityHeaders.js';
import { googleEnabled } from './services/google.js';
import { parseCvUpload } from './middleware/uploadCv.js';
import { parsePhotoUpload } from './middleware/uploadPhoto.js';
import { materialsRouter } from './routes/materials.js';
import { parseMaterialUpload } from './middleware/uploadMaterial.js';
import { bookingsRouter } from './routes/bookings.js';
import { getWallet } from './services/refunds.js';
import { countUnread } from './services/bookings.js';
import { profileRouter } from './routes/profile.js';
import { releaseExpiredHolds } from './services/payments.js';
import { limitAuthAttempts } from './middleware/limitAuth.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import nunjucks from 'nunjucks';
import { pool } from './db/pool.js';
import { env } from './config/env.js';
import { googleCalendarUrl } from './lib/google-calendar.js';
import { populateUser } from './middleware/auth.js';
import { csrfProtection } from './middleware/csrf.js';
import { parseCourseImageMultipart } from './middleware/uploadCourseImage.js';
import { errorHandler } from './middleware/errorHandler.js';
import { authRouter } from './routes/auth.js';
import { homeRouter } from './routes/home.js';
import { coordinatorRouter } from './routes/coordinator.js';
import { sessionsRouter } from './routes/sessions.js';
import { trainerRouter } from './routes/trainer.js';
import { learnerRouter } from './routes/learner.js';
import { preferencesRouter } from './routes/preferences.js';
import { dashboardRouter } from './routes/dashboard.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function getContactEmail(): string | null {
  const raw = process.env['CONTACT_EMAIL']?.trim();
  if (!raw || raw === 'REPLACE_WITH_REAL_EMAIL') return null;
  return raw;
}

export function createApp(): express.Application {
  const app = express();

  // Trust proxy for secure cookies behind Render/Railway
  if (env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
  }

  app.use(securityHeaders);

  // Health check endpoint (checks DB with SELECT 1)
  app.get('/healthz', async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
    } catch (err) {
      console.error('Healthcheck failed:', err);
      res.status(503).json({ status: 'error', message: 'Database connection failed' });
    }
  });

  // Nunjucks template engine
  const viewsPath = fs.existsSync(path.join(__dirname, 'views'))
    ? path.join(__dirname, 'views')
    : path.join(__dirname, '..', 'src', 'views');
  const nunjucksEnv = nunjucks.configure(viewsPath, {
    autoescape: true,
    express: app,
    noCache: env.NODE_ENV !== 'production',
  });

  // Global template filters
  nunjucksEnv.addFilter('capitalize', (str: string) => {
    if (!str) return '';
    return str.charAt(0).toUpperCase() + str.slice(1);
  });

  const getDateParts = (d: Date) => {
    const fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: env.APP_TIMEZONE,
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const map: Record<string, string> = {};
    for (const part of fmt.formatToParts(d)) {
      map[part.type] = part.value;
    }
    return {
      dateLabel: `${map['weekday']}, ${map['day']} ${map['month']}`,
      timeLabel: `${map['hour']}:${map['minute']}`,
    };
  };

  nunjucksEnv.addFilter('formatDate', (val: unknown) => {
    if (!val) return '';
    const d = val instanceof Date ? val : new Date(String(val));
    if (isNaN(d.getTime())) return '';
    try {
      const { dateLabel, timeLabel } = getDateParts(d);
      return `${dateLabel} · ${timeLabel}`;
    } catch {
      return d.toISOString().replace('T', ' ').slice(0, 16);
    }
  });

  nunjucksEnv.addFilter('formatSessionRange', (startVal: unknown, endVal: unknown) => {
    if (!startVal) return '';
    const s = startVal instanceof Date ? startVal : new Date(String(startVal));
    if (isNaN(s.getTime())) return '';
    try {
      const sp = getDateParts(s);
      if (!endVal) return `${sp.dateLabel} · ${sp.timeLabel}`;
      const e = endVal instanceof Date ? endVal : new Date(String(endVal));
      if (isNaN(e.getTime())) return `${sp.dateLabel} · ${sp.timeLabel}`;
      const ep = getDateParts(e);
      if (sp.dateLabel === ep.dateLabel) {
        return `${sp.dateLabel} · ${sp.timeLabel}–${ep.timeLabel}`;
      }
      return `${sp.dateLabel} · ${sp.timeLabel} – ${ep.dateLabel} · ${ep.timeLabel}`;
    } catch {
      return s.toISOString().replace('T', ' ').slice(0, 16);
    }
  });

  nunjucksEnv.addFilter('truncate', (val: unknown, len: number, killwords: boolean, end: string) => {
    if (val === null || val === undefined) return '';
    const str = val instanceof Date ? val.toISOString() : String(val);
    const length = len || 255;
    if (str.length <= length) return str;
    const ending = end !== undefined ? end : '...';
    if (killwords) {
      return str.substring(0, length) + ending;
    }
    const idx = str.lastIndexOf(' ', length);
    return (idx === -1 ? str.substring(0, length) : str.substring(0, idx)) + ending;
  });

  // Prices are stored in Turkish lira on the course
  const lira = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'TRY', currencyDisplay: 'narrowSymbol' });
  nunjucksEnv.addFilter('price', (val: unknown) => (Number(val) > 0 ? lira.format(Number(val)) : 'Free'));

  nunjucksEnv.addGlobal('appTimezone', env.APP_TIMEZONE);
  nunjucksEnv.addFilter('googleCalendar', googleCalendarUrl);

  app.set('view engine', 'njk');

  // Static assets
  const publicPath = path.join(__dirname, '..', 'public');
  app.use(express.static(publicPath));

  nunjucksEnv.addGlobal('imageExists', (urlPath: string | null | undefined): boolean => {
    if (!urlPath || !urlPath.startsWith('/')) return false;
    const resolved = path.resolve(publicPath, urlPath.slice(1));
    if (!resolved.startsWith(path.resolve(publicPath))) return false;
    return fs.existsSync(resolved);
  });

  // Body parsers
  app.use(express.urlencoded({ extended: true }));
  app.use(express.json());

  // Session configuration
  const PgSessionStore = connectPgSimple(session);
  const sessionStore = new PgSessionStore({
    pool,
    tableName: 'session',
    createTableIfMissing: false,
  });

  app.use(
    session({
      store: sessionStore,
      secret: env.SESSION_SECRET,
      resave: false,
      saveUninitialized: false,
      cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: env.NODE_ENV === 'production',
        maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
      },
    })
  );

  // User population, multipart course photo parsing (memory only), CSRF protection & flash messages
  if (env.NODE_ENV === 'production') app.use('/auth', limitAuthAttempts);
  app.use(populateUser);
  app.use((_req, _res, next) => {
    releaseExpiredHolds().then(() => next(), next);
  });
  app.use(parseCourseImageMultipart);
  app.use(parseMaterialUpload);
  app.use(parsePhotoUpload);
  app.use(parseCvUpload);
  app.use(csrfProtection);
  app.use((req, res, next) => {
    res.locals['currentPath'] = req.path;
    res.locals['contactEmail'] = getContactEmail();
    res.locals['googleEnabled'] = googleEnabled();
    if (
      req.currentUser ||
      req.path === '/' ||
      req.path.startsWith('/sessions') ||
      req.path.startsWith('/my-sessions') ||
      req.path.startsWith('/trainer') ||
      req.path.startsWith('/coordinator') ||
      req.path.startsWith('/dashboard') ||
      req.path.startsWith('/preferences') ||
      req.path.startsWith('/auth')
    ) {
      res.setHeader('Cache-Control', 'no-store, private, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
    }
    next();
  });

  // Mount routes
  app.use('/', profileRouter);
  app.use('/', materialsRouter);
  app.use(async (req, res, next) => {
    if (req.currentUser?.role === 'learner') {
      res.locals['unread'] = await countUnread(req.currentUser.id);
      res.locals['wallet'] = await getWallet(req.currentUser.id);
    }
    next();
  });
  app.use('/', bookingsRouter);
  app.use('/auth', authRouter);
  app.use('/coordinator', coordinatorRouter);
  app.use('/sessions', sessionsRouter);
  app.use('/trainer', trainerRouter);
  app.use('/preferences', preferencesRouter);
  app.use('/dashboard', dashboardRouter);
  app.use('/', homeRouter);
  app.use('/', learnerRouter);

  // 404 handler
  app.use((req, res) => {
    res.status(404);
    if (req.accepts('html')) {
      res.render('pages/error.njk', {
        pageTitle: '404 Not Found - Workshop House',
        statusCode: 404,
        title: 'Page Not Found',
        message: 'The page you requested could not be found.',
      });
      return;
    }
    res.json({ error: 'Not found', statusCode: 404 });
  });

  // 403 Forbidden handler — resource exists but user lacks permission
  app.use((req, res) => {
    res.status(403);
    if (req.accepts('html')) {
      res.render('pages/error.njk', {
        pageTitle: '403 Forbidden - Workshop House',
        statusCode: 403,
        title: 'Access Denied',
        message: 'You do not have permission to access this resource.',
        errorType: '403'
      });
      return;
    }
    res.json({ error: 'Forbidden', statusCode: 403 });
  });

  // Global error handler
  app.use(errorHandler);

  return app;
}

export const app = createApp();
