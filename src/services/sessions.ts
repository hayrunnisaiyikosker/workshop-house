import { fromZonedInput } from '../lib/dates.js';
import { getPaymentState } from './payments.js';
import type { SessionFilters } from '../validation/sessionFilters.js';
import { query, getClient } from '../db/pool.js';
import type { SessionInput } from '../validation/sessions.js';
import { courseRepository } from '../lib/repositories/course.repository.js';
import { sessionRepository } from '../lib/repositories/session.repository.js';
import type { Session } from '../lib/repositories/session.repository.js';

/**
 * Check whether a URL is safe to render as a clickable link.
 * Only http: and https: protocols are allowed; everything else (javascript:,
 * data:, ftp:, scheme-less, etc.) returns false.
 */
export function isSafeHttpUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const u = new URL(url);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export const DEFAULT_COURSE_IMAGE = '/images/workshops/other.jpg';

export interface SessionDetail {
  id: string;
  course_id: string;
  course_title: string;
  course_description: string;
  course_image_url: string;
  trainer_id: string;
  trainer_name: string;
  trainer_email: string;
  starts_at: Date;
  ends_at: Date;
  room: string;
  capacity: number;
  active_enrollments: number;
  remaining_seats: number;
  resource_url: string | null;
  resource_url_is_safe: boolean;
  delivery_mode: string;
  meeting_url: string | null;
  meeting_url_is_safe: boolean;
  can_view_resource?: boolean;
  can_open_materials?: boolean;
  can_view_meeting_link?: boolean;
  my_enrollment_status?: 'active' | 'cancelled' | null;
  my_enrollment_id?: string | null;
  my_checkin_code?: string | null;
  my_attendance_status?: 'attended' | 'absent' | null;
  my_attendance_method?: 'manual' | 'code' | null;
  my_attendance_marked_at?: Date | null;
  my_completed?: boolean;
  created_at: Date;
}

export interface TrainerOption {
  id: string;
  name: string;
  email: string;
}

export interface PublicTrainerSummary {
  has_photo: boolean;
  id: string;
  trainer_name: string;
  bio: string | null;
  skills: string[];
  avatar_url: string | null;
  show_email: boolean;
  email: string | null;
  upcoming_count: number;
  course_titles: string[];
  initials: string;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'T';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return (parts[0]!.charAt(0) + parts[parts.length - 1]!.charAt(0)).toUpperCase();
}

export async function listPublicTrainers(): Promise<PublicTrainerSummary[]> {
  const result = await query<{
    id: string;
    has_photo: boolean;
    trainer_name: string;
    bio: string | null;
    skills: string[] | null;
    avatar_url: string | null;
    show_email: boolean;
    email: string;
    upcoming_count: number;
    course_titles: string[] | null;
  }>(
    `SELECT u.id,
            (u.photo_data IS NOT NULL) AS has_photo,
            u.name AS trainer_name,
            u.bio,
            u.skills,
            u.avatar_url,
            u.show_email,
            u.email,
            COUNT(DISTINCT s.id) FILTER (WHERE s.ends_at >= NOW())::int AS upcoming_count,
            COALESCE(
              ARRAY_AGG(DISTINCT c.title ORDER BY c.title) FILTER (WHERE c.title IS NOT NULL),
              '{}'
            ) AS course_titles
     FROM users u
     LEFT JOIN sessions s ON s.trainer_id = u.id
     LEFT JOIN courses c ON c.id = s.course_id
     WHERE EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id = u.id AND ur.role = 'trainer')
     GROUP BY u.id, u.name, u.bio, u.skills, u.avatar_url, u.show_email, u.email
     ORDER BY u.name ASC`
  );
  return result.rows.map((row) => ({
    id: row.id,
    has_photo: row.has_photo,
    trainer_name: row.trainer_name,
    bio: row.bio,
    skills: row.skills ?? [],
    avatar_url: row.avatar_url,
    show_email: Boolean(row.show_email),
    email: row.show_email ? row.email : null,
    upcoming_count: row.upcoming_count ?? 0,
    course_titles: row.course_titles ?? [],
    initials: getInitials(row.trainer_name),
  }));
}

export async function listTrainers(): Promise<TrainerOption[]> {
  // Everyone holding the trainer role, whatever their default role is
  const res = await query<TrainerOption>(
    `SELECT u.id, u.name, u.email FROM users u
     JOIN user_roles r ON r.user_id = u.id AND r.role = 'trainer' ORDER BY u.name`
  );
  return res.rows;
}

export async function listSessions(currentUserId?: string): Promise<SessionDetail[]> {
  const sql = `
    SELECT 
      s.id,
      s.course_id,
      c.title AS course_title,
      c.description AS course_description,
      c.image_url AS course_image_url,
      s.trainer_id,
      u.name AS trainer_name,
      u.email AS trainer_email,
      s.starts_at,
      s.ends_at,
      s.room,
      s.capacity,
      COALESCE(e_count.active_count, 0)::int AS active_enrollments,
      (s.capacity - COALESCE(e_count.active_count, 0))::int AS remaining_seats,
      s.resource_url,
      s.delivery_mode,
      s.meeting_url,
      s.created_at,
      my_e.status AS my_enrollment_status,
      my_e.id AS my_enrollment_id,
      my_e.checkin_code AS my_checkin_code
    FROM sessions s
    JOIN courses c ON c.id = s.course_id
    JOIN users u ON u.id = s.trainer_id
    LEFT JOIN (
      SELECT session_id, COUNT(*) AS active_count
      FROM enrollments
      WHERE status = 'active'
      GROUP BY session_id
    ) e_count ON e_count.session_id = s.id
    LEFT JOIN (
      SELECT id, session_id, status, checkin_code
      FROM enrollments
      WHERE learner_id = $1
    ) my_e ON my_e.session_id = s.id
    ORDER BY s.starts_at ASC
  `;

  const result = await query<SessionDetail>(sql, [currentUserId || null]);
  return result.rows.map((r) => ({
    ...r,
    course_image_url: r.course_image_url || DEFAULT_COURSE_IMAGE,
    resource_url_is_safe: isSafeHttpUrl(r.resource_url),
    meeting_url_is_safe: isSafeHttpUrl(r.meeting_url),
  }));
}

export async function getSessionById(
  id: string,
  userId?: string,
  userRole?: string
): Promise<SessionDetail | null> {
  const sql = `
    SELECT 
      s.id,
      s.course_id,
      c.title AS course_title,
      c.description AS course_description,
      c.image_url AS course_image_url,
      s.trainer_id,
      u.name AS trainer_name,
      u.email AS trainer_email,
      s.starts_at,
      s.ends_at,
      s.room,
      s.capacity,
      COALESCE(e_count.active_count, 0)::int AS active_enrollments,
      (s.capacity - COALESCE(e_count.active_count, 0))::int AS remaining_seats,
      s.resource_url,
      s.delivery_mode,
      s.meeting_url,
      s.created_at,
      my_e.status AS my_enrollment_status,
      my_e.id AS my_enrollment_id,
      my_e.checkin_code AS my_checkin_code,
      a.status AS my_attendance_status,
      a.method AS my_attendance_method,
      a.marked_at AS my_attendance_marked_at,
      (comp.id IS NOT NULL) AS my_completed
    FROM sessions s
    JOIN courses c ON c.id = s.course_id
    JOIN users u ON u.id = s.trainer_id
    LEFT JOIN (
      SELECT session_id, COUNT(*) AS active_count
      FROM enrollments
      WHERE status = 'active'
      GROUP BY session_id
    ) e_count ON e_count.session_id = s.id
    LEFT JOIN (
      SELECT id, session_id, status, checkin_code
      FROM enrollments
      WHERE learner_id = $2
    ) my_e ON my_e.session_id = s.id
    LEFT JOIN attendance a ON a.enrollment_id = my_e.id
    LEFT JOIN completions comp ON comp.enrollment_id = my_e.id
    WHERE s.id = $1
  `;

  const result = await query<SessionDetail>(sql, [id, userId || null]);
  const session = result.rows[0];
  if (!session) {
    return null;
  }

  // Rule: Resource link visible only to actively enrolled learners, the session's trainer, and coordinator.
  const isCoordinator = userRole === 'coordinator';
  const isSessionTrainer = userRole === 'trainer' && userId === session.trainer_id;
  const unpaid = session.my_enrollment_id
    ? (await getPaymentState(session.my_enrollment_id)).pending
    : false;
  if (unpaid) session.my_checkin_code = null;
  const isActivelyEnrolled = session.my_enrollment_status === 'active' && !unpaid;

  // Uploaded materials do not depend on a session link being set
  session.can_open_materials = isCoordinator || isSessionTrainer || isActivelyEnrolled;
  session.can_view_resource = Boolean(
    session.resource_url && (isCoordinator || isSessionTrainer || isActivelyEnrolled)
  );
  session.course_image_url = session.course_image_url || DEFAULT_COURSE_IMAGE;
  session.resource_url_is_safe = isSafeHttpUrl(session.resource_url);
  session.meeting_url_is_safe = isSafeHttpUrl(session.meeting_url);
  session.can_view_meeting_link = Boolean(
    session.meeting_url && (isCoordinator || isSessionTrainer || isActivelyEnrolled)
  );

  return session;
}

export async function createSession(data: SessionInput): Promise<Session> {
  return sessionRepository.create({
    courseId: data.course_id,
    trainerId: data.trainer_id,
    startsAt: fromZonedInput(data.starts_at),
    endsAt: fromZonedInput(data.ends_at),
    room: data.room ?? '',
    capacity: data.capacity,
    resourceUrl: data.resource_url || null,
    deliveryMode: data.delivery_mode,
    meetingUrl: data.meeting_url || null,
  });
}

export type UpdateSessionResult =
  | { success: true; session: SessionDetail }
  | { success: false; error: string };

export async function updateSession(id: string, data: SessionInput): Promise<UpdateSessionResult> {
  const client = await getClient();
  try {
    await client.query('BEGIN');

    // Lock session row to verify current active enrollments
    const sessionRes = await client.query<{ id: string }>(
      'SELECT id FROM sessions WHERE id = $1 FOR UPDATE',
      [id]
    );
    if (!sessionRes.rows[0]) {
      await client.query('ROLLBACK');
      return { success: false, error: 'Session not found' };
    }

    // Count active enrollments
    const countRes = await client.query<{ active_count: string }>(
      "SELECT COUNT(*) AS active_count FROM enrollments WHERE session_id = $1 AND status = 'active'",
      [id]
    );
    const activeCount = parseInt(countRes.rows[0]?.active_count || '0', 10);

    // Business rule: Capacity cannot be lowered below active enrollments.
    if (data.capacity < activeCount) {
      await client.query('ROLLBACK');
      return {
        success: false,
        error: `Capacity cannot be lowered to ${data.capacity} because there are already ${activeCount} active enrollments.`,
      };
    }

    await client.query(
      `UPDATE sessions
       SET course_id = $1, trainer_id = $2, starts_at = $3, ends_at = $4, room = $5, capacity = $6, resource_url = $7, delivery_mode = $8, meeting_url = $9
       WHERE id = $10`,
      [
        data.course_id,
        data.trainer_id,
        fromZonedInput(data.starts_at),
        fromZonedInput(data.ends_at),
        data.room ?? '',
        data.capacity,
        data.resource_url || null,
        data.delivery_mode,
        data.meeting_url || null,
        id,
      ]
    );

    await client.query('COMMIT');

    const updated = await getSessionById(id);
    return { success: true, session: updated! };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function deleteSession(id: string): Promise<boolean> {
  const result = await query('DELETE FROM sessions WHERE id = $1', [id]);
  return (result.rowCount ?? 0) > 0;
}

export type TrainerResourceResult =
  | { status: 'OK' }
  | { status: 'FORBIDDEN' }
  | { status: 'NOT_FOUND' };

export async function updateTrainerResource(
  sessionId: string,
  trainerId: string,
  resourceUrl: string | null
): Promise<TrainerResourceResult> {
  const result = await query<{ trainer_id: string }>(
    'SELECT trainer_id FROM sessions WHERE id = $1',
    [sessionId]
  );

  const session = result.rows[0];
  if (!session) {
    return { status: 'NOT_FOUND' };
  }

  // Business rule: Trainer can touch only their own sessions (resource, announcements, attendance); other -> 403.
  if (session.trainer_id !== trainerId) {
    return { status: 'FORBIDDEN' };
  }

  await query('UPDATE sessions SET resource_url = $1 WHERE id = $2', [resourceUrl, sessionId]);
  return { status: 'OK' };
}

export async function listTrainerSessions(trainerId: string): Promise<SessionDetail[]> {
  const sql = `
    SELECT 
      s.id,
      s.course_id,
      c.title AS course_title,
      c.description AS course_description,
      c.image_url AS course_image_url,
      s.trainer_id,
      u.name AS trainer_name,
      u.email AS trainer_email,
      s.starts_at,
      s.ends_at,
      s.room,
      s.capacity,
      COALESCE(e_count.active_count, 0)::int AS active_enrollments,
      (s.capacity - COALESCE(e_count.active_count, 0))::int AS remaining_seats,
      s.resource_url,
      s.delivery_mode,
      s.meeting_url,
      s.created_at
    FROM sessions s
    JOIN courses c ON c.id = s.course_id
    JOIN users u ON u.id = s.trainer_id
    LEFT JOIN (
      SELECT session_id, COUNT(*) AS active_count
      FROM enrollments
      WHERE status = 'active'
      GROUP BY session_id
    ) e_count ON e_count.session_id = s.id
    WHERE s.trainer_id = $1
    ORDER BY s.starts_at ASC
  `;

  const result = await query<SessionDetail>(sql, [trainerId]);
  return result.rows.map((r) => ({
    ...r,
    can_view_resource: Boolean(r.resource_url),
    resource_url_is_safe: isSafeHttpUrl(r.resource_url),
    meeting_url_is_safe: isSafeHttpUrl(r.meeting_url),
  }));
}
export const SESSIONS_PER_PAGE = 6;

export interface SessionPage {
  items: SessionDetail[];
  total: number;
  page: number;
  pageCount: number;
  firstItem: number;
  lastItem: number;
}

export interface CourseOption {
  id: string;
  title: string;
}

export async function listCourseOptions(): Promise<CourseOption[]> {
  const allCourses = await courseRepository.findAll();
  return allCourses.map((c) => ({ id: c.id, title: c.title }));
}

export async function listSessionsPage(
  filters: SessionFilters,
  currentUserId?: string
): Promise<SessionPage> {
  const params: unknown[] = [currentUserId || null];
  const where: string[] = ['s.ends_at >= NOW()'];
  const add = (value: unknown): string => {
    params.push(value);
    return `$${params.length}`;
  };

  if (filters.q) {
    const p = add(`%${filters.q.replace(/[\\%_]/g, '\\$&')}%`);
    where.push(`(c.title ILIKE ${p} OR c.description ILIKE ${p})`);
  }
  if (filters.delivery) where.push(`s.delivery_mode = ${add(filters.delivery)}`);
  if (filters.from) where.push(`s.starts_at >= ${add(filters.from)}::date`);
  if (filters.to) where.push(`s.starts_at < (${add(filters.to)}::date + 1)`);
  if (filters.course) where.push(`s.course_id = ${add(filters.course)}::uuid`);
  if (filters.price) where.push(filters.price === 'free' ? 'c.price_try = 0' : 'c.price_try > 0');
  // A reversed range is reported to the user and not applied
  const reversed = (filters.min_price ?? 0) > (filters.max_price ?? Infinity);
  if (!reversed && filters.min_price !== undefined) where.push(`c.price_try >= ${add(filters.min_price)}`);
  if (!reversed && filters.max_price !== undefined) where.push(`c.price_try <= ${add(filters.max_price)}`);
  if (filters.free) where.push('(s.capacity - COALESCE(e_count.active_count, 0)) > 0');

  const fromSql = `
    FROM sessions s
    JOIN courses c ON c.id = s.course_id
    JOIN users u ON u.id = s.trainer_id
    LEFT JOIN (
      SELECT session_id, COUNT(*) AS active_count
      FROM enrollments
      WHERE status = 'active'
      GROUP BY session_id
    ) e_count ON e_count.session_id = s.id
    LEFT JOIN (
      SELECT id, session_id, status, checkin_code
      FROM enrollments
      WHERE learner_id = $1
    ) my_e ON my_e.session_id = s.id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
  `;

  const countRes = await query<{ count: string }>(
    `SELECT COUNT(*) AS count ${fromSql}`,
    [...params]
  );
  const total = parseInt(countRes.rows[0]?.count ?? '0', 10);
  const pageCount = Math.max(1, Math.ceil(total / SESSIONS_PER_PAGE));
  const page = Math.min(filters.page, pageCount);

  const limitP = add(SESSIONS_PER_PAGE);
  const offsetP = add((page - 1) * SESSIONS_PER_PAGE);

  const rowsRes = await query<SessionDetail>(
    `SELECT
       s.id, s.course_id, c.title AS course_title, c.description AS course_description,
       c.image_url AS course_image_url,
       s.trainer_id, u.name AS trainer_name, u.email AS trainer_email,
       s.starts_at, s.ends_at, s.room, s.capacity,
       COALESCE(e_count.active_count, 0)::int AS active_enrollments,
       (s.capacity - COALESCE(e_count.active_count, 0))::int AS remaining_seats,
       s.resource_url, s.delivery_mode, s.meeting_url, s.created_at,
       my_e.status AS my_enrollment_status,
       my_e.id AS my_enrollment_id,
       my_e.checkin_code AS my_checkin_code
     ${fromSql}
     ORDER BY s.starts_at ASC, s.id ASC
     LIMIT ${limitP} OFFSET ${offsetP}`,
    params
  );

  const items = rowsRes.rows.map((r) => ({
    ...r,
    course_image_url: r.course_image_url || DEFAULT_COURSE_IMAGE,
    resource_url_is_safe: isSafeHttpUrl(r.resource_url),
    meeting_url_is_safe: isSafeHttpUrl(r.meeting_url),
  }));

  return {
    items,
    total,
    page,
    pageCount,
    firstItem: total === 0 ? 0 : (page - 1) * SESSIONS_PER_PAGE + 1,
    lastItem: (page - 1) * SESSIONS_PER_PAGE + items.length,
  };
}