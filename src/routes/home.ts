import { Router, type Request, type Response } from 'express';
import { listPublicTrainers, listSessions } from '../services/sessions.js';

export const homeRouter = Router();

homeRouter.get('/', (_req: Request, res: Response) => {
  res.redirect(301, '/home');
});

homeRouter.get('/home', async (req: Request, res: Response) => {
  const currentUserId = req.currentUser?.id;
  const allSessions = await listSessions(currentUserId);
  // Show only future/ongoing sessions on homepage, soonest first
  const now = new Date();
  const upcoming = allSessions
    .filter((s) => new Date(s.ends_at) >= now)
    .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime());

  // Feature the earliest upcoming session that still has free seats;
  // if all upcoming sessions are full, feature the earliest one.
  const featuredSession = upcoming.find((s) => s.remaining_seats > 0) ?? upcoming[0] ?? null;
  const otherSessions = featuredSession
    ? upcoming.filter((s) => s.id !== featuredSession.id)
    : [];

  res.render('pages/home.njk', {
    pageTitle: 'Home - Workshop House',
    featuredSession,
    sessions: otherSessions,
    hasUpcoming: upcoming.length > 0,
  });
});

homeRouter.get('/about', (_req: Request, res: Response) => {
  res.render('pages/about.njk', {
    pageTitle: 'About - Workshop House',
  });
});

homeRouter.get('/community', async (_req: Request, res: Response) => {
  const trainers = await listPublicTrainers();
  res.render('pages/community.njk', {
    pageTitle: 'Community - Workshop House',
    trainers,
  });
});
