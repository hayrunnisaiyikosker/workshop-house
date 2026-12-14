import { db } from '../../db/drizzle.js';
import { courses } from '../../db/schema.js';
import { eq } from 'drizzle-orm';

export interface Course {
  id: string;
  title: string;
  description: string;
  createdAt: Date;
}

/** Repository for the `courses` table. All access goes through Drizzle. */
export const courseRepository = {
  /** List every course, ordered by title. */
  async findAll(): Promise<Course[]> {
    const rows = await db
      .select({ id: courses.id, title: courses.title, description: courses.description, createdAt: courses.createdAt })
      .from(courses)
      .orderBy(courses.title);
    return rows.map((r): Course => ({ id: rows[0]!.id!, title: r.title, description: r.description, createdAt: r.createdAt ?? new Date() }));
  },

  /** Find a single course by its UUID. */
  async findById(id: string): Promise<Course | null> {
    const rows = await db
      .select({ id: courses.id, title: courses.title, description: courses.description, createdAt: courses.createdAt })
      .from(courses)
      .where(eq(courses.id, id));
    if (rows.length === 0) return null;
    return { id: rows[0]!.id!, title: rows[0]!.title, description: rows[0]!.description, createdAt: rows[0]!.createdAt ?? new Date() };
  },

  /** Insert a new course and return the created row. */
  async create(data: { title: string; description: string }): Promise<Course> {
    const rows = await db
      .insert(courses)
      .values(data)
      .returning({
        id: courses.id,
        title: courses.title,
        description: courses.description,
        createdAt: courses.createdAt,
      });
    if (!rows[0]) throw new Error('Failed to create course');
    return { id: rows[0]!.id!, title: rows[0]!.title, description: rows[0]!.description, createdAt: rows[0]!.createdAt ?? new Date() };
  },
};
