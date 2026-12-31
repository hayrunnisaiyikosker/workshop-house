import { getOverview } from '../services/admin.js';
import { Router, type Request, type Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/requireRole.js';
import { paginate } from '../lib/paginate.js';
import { getDashboardMetrics } from '../services/dashboard.js';

export const dashboardRouter = Router();

dashboardRouter.use(requireAuth);
dashboardRouter.use(requireRole(['trainer', 'coordinator']));

dashboardRouter.get('/', async (req: Request, res: Response) => {
  const userId = req.currentUser!.id;
  const userRole = req.currentUser!.role;

  const metrics = await getDashboardMetrics(userId, userRole);

  const pager = paginate(metrics.sessions, req.query, '/dashboard', 6);

  res.render('pages/dashboard.njk', {
    pageTitle: 'Operational Dashboard - Workshop House',
    metrics,
    breakdown: pager.items,
    pager,
    overview: userRole === 'coordinator' ? await getOverview() : null,
  });
});