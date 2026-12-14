import { courseRepository } from '../lib/repositories/course.repository.js';
import type { Course as RepositoryCourse } from '../lib/repositories/course.repository.js';
import type { CourseInput } from '../validation/courses.js';

export interface Course {
  id: string;
  title: string;
  description: string;
  created_at: Date;
  session_count?: number;
}

function toServiceCourse(course: RepositoryCourse, sessionCount?: number): Course {
  const result: Course = {
    id: course.id,
    title: course.title,
    description: course.description,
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

export async function createCourse(data: CourseInput): Promise<Course> {
  const course = await courseRepository.create({
    title: data.title,
    description: data.description,
  });
  return toServiceCourse(course);
}

export async function updateCourse(id: string, data: CourseInput): Promise<Course | null> {
  const course = await courseRepository.update(id, {
    title: data.title,
    description: data.description,
  });
  return course ? toServiceCourse(course) : null;
}

export async function deleteCourse(id: string): Promise<boolean> {
  try {
    return await courseRepository.delete(id);
  } catch (err) {
    // Keep the error code the routes already know: Prisma reports a foreign key
    // violation as P2003, PostgreSQL itself as 23503.
    if (typeof err === 'object' && err !== null && 'code' in err && (err as { code: unknown }).code === 'P2003') {
      throw Object.assign(new Error('Course still has sessions'), { code: '23503' });
    }
    throw err;
  }
}