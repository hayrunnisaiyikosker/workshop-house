import { buildCalendar } from '../lib/calendar.js';
import { recommend } from '../services/recommendations.js';
import { getSessionAdminInfo } from '../services/admin.js';
import { getSessionPrices } from '../services/payments.js';
import { getTrainerDetails } from '../services/trainer-profile.js';
import { Router, type Request, type Response } from 'express';
import { listPublicTrainers, listSessions, type SessionDetail } from '../services/sessions.js';
import { deriveCategory } from '../lib/category.js';

export const homeRouter = Router();

const CARD_TINTS = ['sage', 'blush', 'lavender'] as const;
type CardTint = (typeof CARD_TINTS)[number];

interface HomeSessionView extends SessionDetail {
  price: number;
  category: string;
  tint: CardTint;
  photo: string;
}

// Workshop photos from /public/images/workshops/, matched by category.
const WORKSHOPS_PHOTOS_DIR = '/images/workshops';

// Map category display names to filenames in the workshops directory.
const WORKSHOPS_PHOTOS: Record<string, string> = {
  'Knitting & Textiles': 'knitting.jpg',
  'Glass & Ceramics': 'stained-glass.jpg',
  Painting: 'painting.jpg',
  Other: 'other.jpg',
};

// Derive a workshop-photo path from a category.
// Priority 1: /public/images/workworks/<category>.jpg (if it exists).
// Priority 2: /public/css/theme.css CATEGORY_PHOTOS fallback.
function workshopsPhotoFromCategory(category: string): string {
  const dirPhoto = `${WORKSHOPS_PHOTOS_DIR}/${WORKSHOPS_PHOTOS[category] || 'other.jpg'}`;
  // The `imageExists` Nunjucks filter will resolve this at render time;
  // if the file is missing, the filter returns false and the fallback
  // CATEGORY_PHOTOS map is used instead.
  return dirPhoto;
}

function enrichHomeSessions(sessions: Array<SessionDetail & { price: number }>): {
  enriched: HomeSessionView[];
  categories: string[];
} {
  const categoryTintMap = new Map<string, CardTint>();
  const categories: string[] = [];

  const enriched = sessions.map((s) => {
    const category = deriveCategory(s.course_title);
    let tint = categoryTintMap.get(category);
    if (!tint) {
      tint = CARD_TINTS[categories.length % CARD_TINTS.length] ?? 'sage';
      categoryTintMap.set(category, tint);
      categories.push(category);
    }
    return {
      ...s,
      category,
      tint,
      photo: workshopsPhotoFromCategory(category),
    };
  });

  return { enriched, categories };
}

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

  const prices = await getSessionPrices();
  const { enriched, categories } = enrichHomeSessions(upcoming.map((s) => ({ ...s, price: prices.get(s.id) ?? 0 })));

  // Feature the earliest upcoming session that still has free seats;
  // if all upcoming sessions are full, feature the earliest one.
  const featuredSession = enriched.find((s) => s.remaining_seats > 0) ?? enriched[0] ?? null;
  const otherSessions = featuredSession
    ? enriched.filter((s) => s.id !== featuredSession.id)
    : [];

  // Keep the page short: the calendar and the list page hold the rest
  const listed = otherSessions.slice(0, 3);
  const shown = new Set([featuredSession?.id, ...listed.map((s) => s.id)].filter((x): x is string => Boolean(x)));
  const all = await listSessions(currentUserId);
  const suspended = new Set([...(await getSessionAdminInfo())].filter(([, v]) => v.suspended_at).map(([id]) => id));
  const rec = recommend(all.filter((s) => !suspended.has(s.id)), shown);
  const calendar = buildCalendar(
    all.filter((s) => !suspended.has(s.id)).map((s) => ({ id: s.id, title: s.course_title, starts_at: s.starts_at, ends_at: s.ends_at })),
    req.query['month'],
    req.query['day']
  );

  res.render('pages/home.njk', {
    calendar,
    recommended: { ...rec, items: rec.items.map((s) => ({ ...s, price: prices.get(s.id) ?? 0 })) },
    pageTitle: 'Home - Workshop House',
    featuredSession,
    sessions: listed,
    categories,
    hasUpcoming: enriched.length > 0,
  });
});

homeRouter.get('/about', (_req: Request, res: Response) => {
  res.render('pages/about.njk', {
    pageTitle: 'About - Workshop House',
  });
});

// Public trainer data plus their sessions, split into upcoming and past
async function trainersWithSessions() {
  const [trainers, all] = await Promise.all([listPublicTrainers(), listSessions()]);
  const now = Date.now();
  const sorted = all
    .map((s) => ({ ...s, category: deriveCategory(s.course_title) }))
    .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime());
  const upcoming = sorted.filter((s) => new Date(s.ends_at).getTime() >= now);
  return {
    upcoming,
    trainers: trainers.map((t) => {
      const own = sorted.filter((s) => s.trainer_id === t.id);
      return {
        ...t,
        categories: [...new Set(own.map((s) => s.category))],
        upcoming: own.filter((s) => new Date(s.ends_at).getTime() >= now),
        past: own.filter((s) => new Date(s.ends_at).getTime() < now).reverse(),
      };
    }),
  };
}

homeRouter.get('/community', async (_req: Request, res: Response) => {
  const { trainers, upcoming } = await trainersWithSessions();
  res.render('pages/community.njk', {
    pageTitle: 'Community - Workshop House',
    trainers,
    events: upcoming.slice(0, 3),
  });
});

homeRouter.get('/community/trainers/:id', async (req: Request, res: Response) => {
  const { trainers } = await trainersWithSessions();
  const trainer = trainers.find((t) => t.id === req.params['id']);
  if (!trainer) {
    res.status(404);
    return res.render('pages/error.njk', {
      pageTitle: '404 Trainer Not Found',
      statusCode: 404,
      title: 'Trainer Not Found',
      message: 'The requested trainer profile does not exist.',
    });
  }
  const details = await getTrainerDetails(trainer.id);
  res.render('pages/trainer-profile.njk', {
    details,
    pageTitle: `${trainer.trainer_name} - Workshop House`,
    trainer,
  });
});
