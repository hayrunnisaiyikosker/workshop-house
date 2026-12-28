import { deriveCategory } from '../lib/category.js';
import type { SessionDetail } from './sessions.js';

/**
 * Up to three bookable sessions, one per course. For a learner with history they share a
 * category with past bookings; otherwise they are the ones with the most bookings.
 */
export function recommend<T extends SessionDetail>(all: T[], shownIds: Set<string>) {
  const mine = all.filter((s) => s.my_enrollment_status === 'active');
  const liked = new Set(mine.map((s) => deriveCategory(s.course_title)));
  const booked = new Set(mine.map((s) => s.course_id));
  const now = Date.now();
  const candidates = all.filter(
    (s) => new Date(s.starts_at).getTime() > now && s.remaining_seats > 0 && !booked.has(s.course_id) && !shownIds.has(s.id)
  );
  const matching = candidates.filter((s) => liked.has(deriveCategory(s.course_title)));
  const personal = matching.length > 0;
  const ranked = (personal ? matching : candidates).sort((a, b) => b.active_enrollments - a.active_enrollments);
  const courses = new Set<string>();
  const items = ranked.filter((s) => !courses.has(s.course_id) && courses.add(s.course_id)).slice(0, 3);
  return { title: personal ? 'You might enjoy' : 'Popular workshops', items };
}
