import { query } from '../db/pool.js';
import type { AuthenticatedUser } from './auth.js';

export interface Material {
  id: string;
  course_id: string;
  kind: string;
  title: string;
  description: string | null;
  url: string | null;
  file_name: string | null;
  sort_order: number;
}

/** What the active profile may do with one course's materials. */
export async function materialAccess(courseId: string, user: AuthenticatedUser): Promise<'manage' | 'view' | null> {
  if (user.role === 'coordinator') return 'manage';
  if (user.role === 'trainer') {
    const res = await query('SELECT 1 FROM sessions WHERE course_id::text = $1 AND trainer_id = $2 LIMIT 1', [courseId, user.id]);
    return res.rows.length > 0 ? 'manage' : null;
  }
  const res = await query(
    `SELECT 1 FROM enrollments e JOIN sessions s ON s.id = e.session_id
     WHERE s.course_id::text = $1 AND e.learner_id = $2 AND e.status = 'active'
       AND (e.payment_due_at IS NULL OR e.paid_at IS NOT NULL) LIMIT 1`,
    [courseId, user.id]
  );
  return res.rows.length > 0 ? 'view' : null;
}

const COLUMNS = 'id, course_id, kind, title, description, url, file_name, sort_order';

export async function listMaterials(courseId: string): Promise<Material[]> {
  const res = await query<Material>(
    `SELECT ${COLUMNS} FROM course_materials WHERE course_id::text = $1 ORDER BY sort_order, created_at`,
    [courseId]
  );
  return res.rows;
}

export async function getMaterial(id: string): Promise<Material | null> {
  const res = await query<Material>(`SELECT ${COLUMNS} FROM course_materials WHERE id::text = $1`, [id]);
  return res.rows[0] ?? null;
}

export async function getMaterialFile(id: string) {
  const res = await query<{ file_data: Buffer; file_name: string; mime_type: string }>(
    'SELECT file_data, file_name, mime_type FROM course_materials WHERE id::text = $1 AND file_data IS NOT NULL',
    [id]
  );
  return res.rows[0] ?? null;
}

/** Announcements and session links the viewer is entitled to for this course. */
export async function courseUpdates(courseId: string, user: AuthenticatedUser) {
  const visible =
    user.role === 'learner'
      ? `EXISTS (SELECT 1 FROM enrollments e WHERE e.session_id = s.id AND e.learner_id = $2
           AND e.status = 'active' AND (e.payment_due_at IS NULL OR e.paid_at IS NOT NULL))`
      : user.role === 'trainer'
        ? 's.trainer_id = $2'
        : '$2::uuid IS NOT NULL';
  const announcements = await query<{ body: string; created_at: Date; starts_at: Date }>(
    `SELECT a.body, a.created_at, s.starts_at FROM announcements a JOIN sessions s ON s.id = a.session_id
     WHERE s.course_id::text = $1 AND ${visible} ORDER BY a.created_at DESC LIMIT 10`,
    [courseId, user.id]
  );
  const links = await query<{ resource_url: string; starts_at: Date }>(
    `SELECT s.resource_url, s.starts_at FROM sessions s
     WHERE s.course_id::text = $1 AND s.resource_url ~* '^https?://' AND ${visible} ORDER BY s.starts_at`,
    [courseId, user.id]
  );
  return { announcements: announcements.rows, links: links.rows };
}
