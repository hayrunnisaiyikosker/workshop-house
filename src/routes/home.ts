import { Router, type Request, type Response } from 'express';
import { listPublicTrainers, listSessions, type SessionDetail } from '../services/sessions.js';

export const homeRouter = Router();

const CARD_TINTS = ['sage', 'blush', 'lavender'] as const;
type CardTint = (typeof CARD_TINTS)[number];

function deriveCategory(title: string): string {
  const lower = title.toLowerCase();
  if (/knit|textile|sew|weave|fiber|embroider/.test(lower)) return 'Knitting & Textiles';
  if (/glass|ceramic|pottery|clay|mosaic/.test(lower)) return 'Glass & Ceramics';
  if (/paint|watercolor|acrylic|draw|sketch/.test(lower)) return 'Painting';
  return 'Other';
}

interface HomeSessionView extends SessionDetail {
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

function enrichHomeSessions(sessions: SessionDetail[]): {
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

  const { enriched, categories } = enrichHomeSessions(upcoming);

  // Feature the earliest upcoming session that still has free seats;
  // if all upcoming sessions are full, feature the earliest one.
  const featuredSession = enriched.find((s) => s.remaining_seats > 0) ?? enriched[0] ?? null;
  const otherSessions = featuredSession
    ? enriched.filter((s) => s.id !== featuredSession.id)
    : [];

  res.render('pages/home.njk', {
    pageTitle: 'Home - Workshop House',
    featuredSession,
    sessions: otherSessions,
    categories,
    hasUpcoming: enriched.length > 0,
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
