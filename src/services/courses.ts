import { courseRepository } from '../lib/repositories/course.repository.js';
import type { Course as RepositoryCourse } from '../lib/repositories/course.repository.js';
import type { CourseInput } from '../validation/courses.js';

export interface Course {
  id: string;
  title: string;
  description: string;
  image_url: string | null;
  created_at: Date;
  session_count?: number;
}

function toServiceCourse(course: RepositoryCourse, sessionCount?: number): Course {
  const result: Course = {
    id: course.id,
    title: course.title,
    description: course.description,
    image_url: course.imageUrl,
    created_at: course.createdAt,
  };
  if (sessionCount !== undefined) {
    result.session_count = sessionCount;
  }
  return result;
}

export async function listCourses(): Promise<Course[]> {
  const rows = await courseRepository.findAllWithSessionCount();
  return rows.map((c) => toServiceCourse(c, c.sessionCount));
}

export async function getCourseById(id: string): Promise<Course | null> {
  const course = await courseRepository.findById(id);
  return course ? toServiceCourse(course) : null;
}

export async function createCourse(data: CourseInput & { image_url?: string | null }): Promise<Course> {
  const course = await courseRepository.create({
    title: data.title,
    description: data.description,
    imageUrl: data.image_url ?? null,
  });
  return toServiceCourse(course);
}

export async function updateCourse(
  id: string,
  data: CourseInput & { image_url?: string | null }
): Promise<Course | null> {
  const course = await courseRepository.update(id, {
    title: data.title,
    description: data.description,
    ...(data.image_url !== undefined ? { imageUrl: data.image_url } : {}),
  });
  return course ? toServiceCourse(course) : null;
}

export type DeleteCourseOutcome = 'deleted' | 'not_found' | 'has_sessions';

export async function deleteCourse(id: string): Promise<DeleteCourseOutcome> {
  // The database would cascade the delete to the sessions, so refuse here instead
  // of silently removing sessions that learners may be enrolled in.
  const sessionCount = await courseRepository.countSessions(id);
  if (sessionCount > 0) return 'has_sessions';
  const deleted = await courseRepository.delete(id);
  return deleted ? 'deleted' : 'not_found';
}
