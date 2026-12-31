import { z } from 'zod';
import { listTrainerOverview, updateTrainer } from '../services/trainers.js';
import { paginate } from '../lib/paginate.js';
import { toZonedInput } from '../lib/dates.js';
import { createAccountLink, createInvitedUser } from '../services/account-links.js';
import { photoType, savePhoto } from '../services/photos.js';
import { ALL_ROLES, setRoles } from '../services/roles.js';
import {
  audit,
  countEnrollments,
  getSessionAdminInfo,
  suspendSession,
  reactivateSession,
  listAllEnrollments,
  listUsers,
  setBlocked,
} from '../services/admin.js';
import { deriveCategory } from '../lib/category.js';
import { setCoursePrice, getCoursePrice, markPaid } from '../services/payments.js';
import { uuidParam } from '../middleware/validateUuidParams.js';
import { Router, type Request, type Response } from 'express';
import { requireRole } from '../middleware/requireRole.js';
import { courseSchema } from '../validation/courses.js';
import { sessionSchema } from '../validation/sessions.js';
import { formatZodErrors } from '../a11y/errors.js';
import { validateAndSaveCourseImage } from '../middleware/uploadCourseImage.js';
import {
  listCourses,
  getCourseById,
  createCourse,
  updateCourse,
  deleteCourse,
} from '../services/courses.js';
import {
  listSessions,
  getSessionById,
  createSession,
  updateSession,
  deleteSession,
  listTrainers,
} from '../services/sessions.js';

export const coordinatorRouter = Router();
coordinatorRouter.param('id', uuidParam);

coordinatorRouter.use(requireRole('coordinator'));

// ================= Courses CRUD =================

coordinatorRouter.get('/courses', async (req: Request, res: Response) => {
  const pager = paginate(await listCourses(), req.query, '/coordinator/courses', 8);
  res.render('pages/coordinator/courses.njk', {
    pageTitle: 'Manage Courses - Coordinator',
    courses: pager.items,
    pager,
  });
});

coordinatorRouter.get('/courses/new', (_req: Request, res: Response) => {
  res.render('pages/coordinator/course-form.njk', {
    pageTitle: 'Create New Course - Coordinator',
    values: {},
    isEdit: false,
  });
});

coordinatorRouter.post('/courses/new', async (req: Request, res: Response) => {
  const parseResult = courseSchema.safeParse(req.body);
  const uploadError = typeof res.locals['uploadError'] === 'string' ? res.locals['uploadError'] : null;

  let savedImageUrl: string | null = null;
  let imageValidationError = uploadError;

  if (!imageValidationError && req.file) {
    const saved = await validateAndSaveCourseImage(req.file.buffer);
    if (!saved.ok) {
      imageValidationError = saved.error;
    } else {
      savedImageUrl = saved.imageUrl;
    }
  }

  if (!parseResult.success || imageValidationError) {
    const errors = parseResult.success
      ? { summary: [] as Array<{ field: string; message: string; id: string }>, byField: {} as Record<string, { field: string; message: string; id: string }> }
      : formatZodErrors(parseResult.error);
    if (imageValidationError) {
      errors.byField['image'] = { field: 'image', message: imageValidationError, id: 'image-error' };
      errors.summary.push({ field: 'image', message: imageValidationError, id: 'image-error' });
    }
    res.status(422);
    return res.render('pages/coordinator/course-form.njk', {
      pageTitle: 'Create New Course - Coordinator',
      values: req.body,
      isEdit: false,
      errors,
    });
  }

  const created = await createCourse({ ...parseResult.data, image_url: savedImageUrl });
  await setCoursePrice(created.id, parseResult.data.price_try);
  req.session.flashSuccess = 'Course created.';
  res.redirect('/coordinator/courses');
});

coordinatorRouter.post('/courses/:id/delete', async (req: Request, res: Response) => {
  const courseId = req.params['id'] as string;
  const outcome = await deleteCourse(courseId);
  if (outcome === 'has_sessions') {
    req.session.flashError = 'This course still has sessions. Delete or move its sessions first.';
  } else if (outcome === 'not_found') {
    req.session.flashError = 'Course not found.';
  } else {
    await audit(req.currentUser!.id, 'course_delete', courseId);
    req.session.flashSuccess = 'Course deleted.';
  }
  res.redirect('/coordinator/courses');
});

coordinatorRouter.get('/courses/:id/edit', async (req: Request, res: Response) => {
  const course = await getCourseById(req.params['id'] as string);
  if (!course) {
    req.session.flashError = 'Course not found.';
    return res.redirect('/coordinator/courses');
  }

  res.render('pages/coordinator/course-form.njk', {
    pageTitle: `Edit Course: ${course.title} - Coordinator`,
    values: { ...course, price_try: await getCoursePrice(course.id) },
    isEdit: true,
    courseId: course.id,
  });
});

coordinatorRouter.post('/courses/:id/edit', async (req: Request, res: Response) => {
  const courseId = req.params['id'] as string;
  const parseResult = courseSchema.safeParse(req.body);
  const uploadError = typeof res.locals['uploadError'] === 'string' ? res.locals['uploadError'] : null;

  let savedImageUrl: string | undefined = undefined;
  let imageValidationError = uploadError;

  if (!imageValidationError && req.file) {
    const saved = await validateAndSaveCourseImage(req.file.buffer);
    if (!saved.ok) {
      imageValidationError = saved.error;
    } else {
      savedImageUrl = saved.imageUrl;
    }
  }

  if (!parseResult.success || imageValidationError) {
    const existing = await getCourseById(courseId);
    const errors = parseResult.success
      ? { summary: [] as Array<{ field: string; message: string; id: string }>, byField: {} as Record<string, { field: string; message: string; id: string }> }
      : formatZodErrors(parseResult.error);
    if (imageValidationError) {
      errors.byField['image'] = { field: 'image', message: imageValidationError, id: 'image-error' };
      errors.summary.push({ field: 'image', message: imageValidationError, id: 'image-error' });
    }
    res.status(422);
    return res.render('pages/coordinator/course-form.njk', {
      pageTitle: 'Edit Course - Coordinator',
      values: { ...req.body, id: courseId, image_url: existing?.image_url ?? null },
      isEdit: true,
      courseId,
      errors,
    });
  }

  const updated = await updateCourse(courseId, {
    ...parseResult.data,
    ...(savedImageUrl !== undefined ? { image_url: savedImageUrl } : {}),
  });
  if (!updated) {
    req.session.flashError = 'Course not found.';
    return res.redirect('/coordinator/courses');
  }

  await setCoursePrice(courseId, parseResult.data.price_try);
  req.session.flashSuccess = 'Course updated.';
  res.redirect('/coordinator/courses');
});

// ================= Sessions CRUD =================

coordinatorRouter.get('/sessions', async (req: Request, res: Response) => {
  const info = await getSessionAdminInfo();
  const sessions = (await listSessions()).map((s) => ({
    ...s,
    ...info.get(s.id),
    category: deriveCategory(s.course_title),
  }));
  // Upcoming sessions first (soonest on top), then the ended ones (latest on top)
  const now = Date.now();
  const time = (d: Date) => new Date(d).getTime();
  sessions.sort((a, b) => {
    const aEnded = time(a.ends_at) < now;
    const bEnded = time(b.ends_at) < now;
    if (aEnded !== bEnded) return aEnded ? 1 : -1;
    return aEnded ? time(b.starts_at) - time(a.starts_at) : time(a.starts_at) - time(b.starts_at);
  });
  const pager = paginate(sessions, req.query, '/coordinator/sessions', 8);
  res.render('pages/coordinator/sessions.njk', {
    pageTitle: 'Manage Sessions - Coordinator',
    sessions: pager.items,
    pager,
  });
});

coordinatorRouter.get('/sessions/new', async (_req: Request, res: Response) => {
  const [courses, trainers] = await Promise.all([listCourses(), listTrainers()]);
  res.render('pages/coordinator/session-form.njk', {
    pageTitle: 'Create New Session - Coordinator',
    courses,
    trainers,
    values: {},
    isEdit: false,
  });
});

coordinatorRouter.post('/sessions/new', async (req: Request, res: Response) => {
  const parseResult = sessionSchema.safeParse(req.body);

  if (!parseResult.success) {
    const [courses, trainers] = await Promise.all([listCourses(), listTrainers()]);
    res.status(422);
    return res.render('pages/coordinator/session-form.njk', {
      pageTitle: 'Create New Session - Coordinator',
      courses,
      trainers,
      values: req.body,
      isEdit: false,
      errors: formatZodErrors(parseResult.error),
    });
  }

  await createSession(parseResult.data);
  req.session.flashSuccess = 'Session created.';
  res.redirect('/coordinator/sessions');
});

coordinatorRouter.get('/sessions/:id/edit', async (req: Request, res: Response) => {
  const sessionId = req.params['id'] as string;
  const [session, courses, trainers] = await Promise.all([
    getSessionById(sessionId),
    listCourses(),
    listTrainers(),
  ]);

  if (!session) {
    req.session.flashError = 'Session not found.';
    return res.redirect('/coordinator/sessions');
  }

  res.render('pages/coordinator/session-form.njk', {
    pageTitle: `Edit Session - Coordinator`,
    courses,
    trainers,
    values: {
      ...session,
      starts_at: toZonedInput(session.starts_at),
      ends_at: toZonedInput(session.ends_at),
    },
    isEdit: true,
    sessionId: session.id,
    activeEnrollments: session.active_enrollments,
  });
});

coordinatorRouter.post('/sessions/:id/edit', async (req: Request, res: Response) => {
  const sessionId = req.params['id'] as string;
  const parseResult = sessionSchema.safeParse(req.body);

  if (!parseResult.success) {
    const [courses, trainers] = await Promise.all([listCourses(), listTrainers()]);
    res.status(422);
    return res.render('pages/coordinator/session-form.njk', {
      pageTitle: 'Edit Session - Coordinator',
      courses,
      trainers,
      values: { ...req.body, id: sessionId },
      isEdit: true,
      sessionId,
      errors: formatZodErrors(parseResult.error),
    });
  }

  const updateResult = await updateSession(sessionId, parseResult.data);
  if (!updateResult.success) {
    const [courses, trainers] = await Promise.all([listCourses(), listTrainers()]);
    res.status(422);
    return res.render('pages/coordinator/session-form.njk', {
      pageTitle: 'Edit Session - Coordinator',
      courses,
      trainers,
      values: { ...req.body, id: sessionId },
      isEdit: true,
      sessionId,
      errors: {
        summary: [{ field: 'capacity', id: 'capacity-error', message: updateResult.error }],
        byField: {
          capacity: { field: 'capacity', id: 'capacity-error', message: updateResult.error },
        },
      },
    });
  }

  req.session.flashSuccess = 'Session updated.';
  res.redirect('/coordinator/sessions');
});

coordinatorRouter.post('/sessions/:id/delete', async (req: Request, res: Response) => {
  const sessionId = req.params['id'] as string;
  if ((await countEnrollments(sessionId)) > 0) {
    req.session.flashError = 'This session has enrollment records, so it cannot be deleted. Suspend it instead.';
  } else {
    await deleteSession(sessionId);
    await audit(req.currentUser!.id, 'session_delete', sessionId);
    req.session.flashSuccess = 'Session deleted.';
  }
  res.redirect('/coordinator/sessions');
});

coordinatorRouter.post('/enrollments/:id/paid', async (req: Request, res: Response) => {
  const ok = await markPaid(req.params['id'] as string);
  if (ok) await audit(req.currentUser!.id, 'payment_confirm', req.params['id'] as string);
  req.session[ok ? 'flashSuccess' : 'flashError'] = ok
    ? 'Payment confirmed.'
    : 'No unpaid reservation found. It may have expired.';
  const session = String(req.body.session_id ?? '');
  res.redirect(
    /^[0-9a-f-]{36}$/i.test(session) ? `/trainer/sessions/${session}/attendance` : '/coordinator/sessions'
  );
});

coordinatorRouter.get('/courses/:id/delete', async (req: Request, res: Response) => {
  const course = (await listCourses()).find((c) => c.id === req.params['id']);
  if (!course) return res.redirect('/coordinator/courses');
  res.render('pages/coordinator/confirm-delete.njk', {
    pageTitle: 'Delete course - Coordinator',
    kind: 'course',
    name: course.title,
    blocked: (course.session_count ?? 0) > 0 ? `It has ${course.session_count} session(s), so it cannot be deleted.` : '',
    action: `/coordinator/courses/${course.id}/delete`,
    back: '/coordinator/courses',
  });
});

coordinatorRouter.get('/sessions/:id/delete', async (req: Request, res: Response) => {
  const session = (await listSessions()).find((s) => s.id === req.params['id']);
  if (!session) return res.redirect('/coordinator/sessions');
  const n = await countEnrollments(session.id);
  res.render('pages/coordinator/confirm-delete.njk', {
    pageTitle: 'Delete session - Coordinator',
    kind: 'session',
    name: session.course_title,
    blocked: n > 0 ? `It has ${n} enrollment record(s), so it cannot be deleted. Suspend it instead.` : '',
    action: `/coordinator/sessions/${session.id}/delete`,
    back: '/coordinator/sessions',
  });
});

coordinatorRouter.post('/sessions/:id/suspend', async (req: Request, res: Response) => {
  const id = req.params['id'] as string;
  const ok = await suspendSession(id, String(req.body.reason ?? '').trim().slice(0, 300));
  if (ok) await audit(req.currentUser!.id, 'session_suspend', id);
  req.session[ok ? 'flashSuccess' : 'flashError'] = ok
    ? 'Workshop suspended.'
    : 'This session cannot be suspended. It has ended or is already suspended.';
  res.redirect('/coordinator/sessions');
});

coordinatorRouter.post('/sessions/:id/reactivate', async (req: Request, res: Response) => {
  const id = req.params['id'] as string;
  const ok = await reactivateSession(id);
  if (ok) await audit(req.currentUser!.id, 'session_reactivate', id);
  req.session[ok ? 'flashSuccess' : 'flashError'] = ok ? 'Workshop reactivated.' : 'This session is not suspended.';
  res.redirect('/coordinator/sessions');
});

coordinatorRouter.get('/enrollments', async (req: Request, res: Response) => {
  const filters = {
    q: String(req.query['q'] ?? '').trim(),
    status: ['active', 'cancelled'].includes(String(req.query['status'])) ? String(req.query['status']) : '',
    session: String(req.query['session'] ?? ''),
  };
  const pager = paginate(await listAllEnrollments(filters), req.query, '/coordinator/enrollments', 15);
  res.render('pages/coordinator/enrollments.njk', {
    pageTitle: 'Enrollments - Coordinator',
    filters,
    rows: pager.items,
    pager,
  });
});

coordinatorRouter.get('/users', async (req: Request, res: Response) => {
  const link = req.session.accountLink;
  delete req.session.accountLink;
  const q = String(req.query['q'] ?? '').trim().slice(0, 100);
  const pager = paginate(await listUsers(q), req.query, '/coordinator/users', 15);
  res.render('pages/coordinator/users.njk', { pageTitle: 'Users and roles - Coordinator', users: pager.items, pager, q, allRoles: ALL_ROLES, link });
});

coordinatorRouter.post('/users/:id/roles', async (req: Request, res: Response) => {
  const userId = req.params['id'] as string;
  const sent = ([] as string[]).concat(req.body.roles ?? []);
  const roles = ALL_ROLES.filter((r) => sent.includes(r));
  const error = await setRoles(req.currentUser!.id, userId, roles);
  if (!error) await audit(req.currentUser!.id, 'roles_update', `${userId}:${roles.join(',')}`);
  req.session[error ? 'flashError' : 'flashSuccess'] = error ?? 'Roles updated.';
  res.redirect('/coordinator/users');
});

coordinatorRouter.post('/users/:id/block', async (req: Request, res: Response) => {
  const id = req.params['id'] as string;
  const blocked = req.body.blocked === '1';
  if (id === req.currentUser!.id) {
    req.session.flashError = 'You cannot block your own account.';
  } else if (await setBlocked(id, blocked)) {
    await audit(req.currentUser!.id, blocked ? 'user_block' : 'user_unblock', id);
    req.session.flashSuccess = blocked ? 'Account blocked.' : 'Account unblocked.';
  } else {
    req.session.flashError = 'User not found.';
  }
  res.redirect('/coordinator/users');
});

const trainerSchema = z.object({
  name: z.string().trim().min(2, 'Enter the trainer’s full name').max(100),
  email: z.string().trim().email('Enter a valid email address').max(254).optional(),
  bio: z.string().trim().max(1000).default(''),
  skills: z.string().trim().max(300).default(''),
  availability_note: z.string().trim().max(300).default(''),
});

/** Saves an optional uploaded photo; returns an error message if it is not a picture. */
async function takePhoto(req: Request, res: Response, userId: string): Promise<string> {
  if (res.locals['uploadError']) return res.locals['uploadError'] as string;
  if (!req.file) return '';
  const mime = photoType(req.file.buffer);
  if (!mime) return 'The photo must be a JPG, PNG or WebP image.';
  await savePhoto(userId, req.file.buffer, mime);
  return '';
}

const origin = (req: Request) => `${req.protocol}://${req.get('host')}`;

coordinatorRouter.get('/trainers', async (req: Request, res: Response) => {
  const link = req.session.accountLink;
  delete req.session.accountLink;
  res.render('pages/coordinator/trainers.njk', {
    pageTitle: 'Trainers - Coordinator',
    trainers: await listTrainerOverview(),
    link,
  });
});

coordinatorRouter.post('/trainers', async (req: Request, res: Response) => {
  const parsed = trainerSchema.required({ email: true }).safeParse(req.body);
  if (!parsed.success) {
    req.session.flashError = parsed.error.issues[0]!.message;
    return res.redirect('/coordinator/trainers');
  }
  const id = await createInvitedUser(parsed.data.name, parsed.data.email, 'trainer');
  if (!id) {
    req.session.flashError = 'That email already has an account. Give it the trainer role under Users.';
    return res.redirect('/coordinator/trainers');
  }
  await updateTrainer(id, parsed.data);
  const photoError = await takePhoto(req, res, id);
  await audit(req.currentUser!.id, 'trainer_create', id);
  req.session.accountLink = origin(req) + (await createAccountLink(id));
  req.session[photoError ? 'flashError' : 'flashSuccess'] = photoError || 'Trainer added. Send them the sign-up link below.';
  res.redirect('/coordinator/trainers');
});

coordinatorRouter.post('/trainers/:id', async (req: Request, res: Response) => {
  const id = req.params['id'] as string;
  const parsed = trainerSchema.safeParse(req.body);
  if (!parsed.success) {
    req.session.flashError = parsed.error.issues[0]!.message;
  } else {
    await updateTrainer(id, parsed.data);
    const photoError = await takePhoto(req, res, id);
    req.session[photoError ? 'flashError' : 'flashSuccess'] = photoError || 'Trainer updated.';
  }
  res.redirect('/coordinator/trainers');
});

coordinatorRouter.post('/users/:id/link', async (req: Request, res: Response) => {
  const id = req.params['id'] as string;
  req.session.accountLink = origin(req) + (await createAccountLink(id));
  await audit(req.currentUser!.id, 'password_link', id);
  req.session.flashSuccess = 'One-time password link created.';
  res.redirect(req.body.back === 'trainers' ? '/coordinator/trainers' : '/coordinator/users');
});
