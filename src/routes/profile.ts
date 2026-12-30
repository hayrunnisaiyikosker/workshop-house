import { requireRole } from '../middleware/requireRole.js';
import { activateLearner } from '../services/roles.js';
import { getCv } from '../services/cv.js';
import { getPhoto, photoType, savePhoto, removePhoto } from '../services/photos.js';
import { Router, type Request, type Response, type NextFunction } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { rotateCsrfToken } from '../middleware/csrf.js';
import { getProfile, updateProfile } from '../services/account.js';
import { listLearnerEnrollments } from '../services/enrollment.js';
import { listSessions } from '../services/sessions.js';
import { audit } from '../services/admin.js';
import { profileSchema, ACCESS_OPTIONS } from '../validation/account.js';
import { formatZodErrors, type FormErrors } from '../a11y/errors.js';

export const profileRouter = Router();

const HOME = { learner: '/my-sessions', trainer: '/dashboard', coordinator: '/dashboard' };

// A coordinator may add a learner profile to their own account; the id comes from the session
profileRouter.post('/profile/activate-learner', requireRole('coordinator'), async (req: Request, res: Response) => {
  const userId = req.currentUser!.id;
  await activateLearner(userId);
  await audit(userId, 'learner_activate', userId);
  req.session.flashSuccess = 'Learner profile activated. You can switch to it from your profile menu.';
  res.redirect('/profile');
});

profileRouter.post('/profile/switch', requireAuth, (req: Request, res: Response, next: NextFunction) => {
  const user = req.currentUser!;
  // Only a role this account holds in the database can become active
  const role = user.roles?.find((r) => r === req.body.role);
  if (!role) {
    res.status(403).render('pages/error.njk', {
      pageTitle: '403 Forbidden - Workshop House',
      statusCode: 403,
      title: 'Access Forbidden',
      message: 'That profile does not belong to your account.',
    });
    return;
  }
  // New session id on every privilege change; the person stays signed in
  req.session.regenerate((err) => {
    if (err) return next(err);
    req.session.userId = user.id;
    req.session.activeRole = role;
    req.session.flashSuccess = `You are now using your ${role} profile.`;
    rotateCsrfToken(req);
    audit(user.id, 'role_switch', role)
      .then(() => req.session.save((e) => (e ? next(e) : res.redirect(HOME[role]))))
      .catch(next);
  });
});

async function renderProfile(req: Request, res: Response, extra: { errors?: FormErrors; values?: object } = {}) {
  const user = req.currentUser!;
  const stored = await getProfile(user.id);
  const now = Date.now();
  let upcoming: Array<{ id: string; title: string; starts_at: Date }> = [];
  let history: typeof upcoming = [];

  if (user.role === 'learner') {
    const mine = (await listLearnerEnrollments(user.id)).filter((e) => e.status === 'active');
    const rows = mine.map((e) => ({ id: e.session_id, title: e.course_title, starts_at: e.starts_at, ends_at: e.ends_at }));
    upcoming = rows.filter((r) => new Date(r.ends_at).getTime() >= now);
    history = rows.filter((r) => new Date(r.ends_at).getTime() < now);
  } else if (user.role === 'trainer') {
    const rows = (await listSessions()).filter((s) => s.trainer_id === user.id);
    const view = rows.map((s) => ({ id: s.id, title: s.course_title, starts_at: s.starts_at, ends_at: s.ends_at }));
    upcoming = view.filter((r) => new Date(r.ends_at).getTime() >= now);
    history = view.filter((r) => new Date(r.ends_at).getTime() < now);
  }

  res.render('pages/profile.njk', {
    pageTitle: 'My Profile - Workshop House',
    profile: { ...stored, ...extra.values },
    options: ACCESS_OPTIONS,
    upcoming,
    history,
    errors: extra.errors,
    saved: req.query['saved'] === '1',
  });
}

profileRouter.get('/profile', requireAuth, (req, res, next) => {
  renderProfile(req, res).catch(next);
});

profileRouter.post('/profile', requireAuth, async (req: Request, res: Response) => {
  const user = req.currentUser!;
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422);
    return renderProfile(req, res, {
      errors: formatZodErrors(parsed.error),
      values: { name: String(req.body.name ?? ''), access_note: String(req.body.access_note ?? '') },
    });
  }
  // Participation needs are only edited from the learner profile
  const stored = await getProfile(user.id);
  await updateProfile(user.id, {
    name: parsed.data.name,
    access_needs: user.role === 'learner' ? parsed.data.access_needs : stored.access_needs,
    access_note: user.role === 'learner' ? parsed.data.access_note : (stored.access_note ?? ''),
  });
  res.redirect('/profile?saved=1');
});

profileRouter.post('/profile/photo', requireAuth, async (req: Request, res: Response) => {
  const userId = req.currentUser!.id;
  if (req.body.remove) {
    await removePhoto(userId);
    req.session.flashSuccess = 'Photo removed.';
  } else {
    const mime = req.file ? photoType(req.file.buffer) : null;
    if (req.file && mime) {
      await savePhoto(userId, req.file.buffer, mime);
      req.session.flashSuccess = 'Photo updated.';
    } else {
      req.session.flashError = (res.locals['uploadError'] as string) || 'Choose a JPG, PNG or WebP image.';
    }
  }
  res.redirect('/profile');
});

// A CV holds personal details, so only its owner and coordinators may open it
profileRouter.get('/users/:id/cv', requireAuth, async (req: Request, res: Response) => {
  const id = req.params['id'] as string;
  const allowed = id === req.currentUser!.id || req.currentUser!.role === 'coordinator';
  const data = allowed && /^[0-9a-f-]{36}$/i.test(id) ? await getCv(id) : null;
  if (!data) {
    res.status(404).type('text').send('CV not found.');
    return;
  }
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="cv.pdf"', 'Cache-Control': 'no-store' });
  res.send(data);
});

profileRouter.get('/users/:id/photo', async (req: Request, res: Response) => {
  const photo = await getPhoto(req.params['id'] as string, req.currentUser);
  if (!photo) {
    res.status(404).end();
    return;
  }
  res.set({ 'Content-Type': photo.photo_mime, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=60' });
  res.send(photo.photo_data);
});
