import { prisma } from '../../db/prisma.js';

export interface Course {
  id: string;
  title: string;
  description: string;
  createdAt: Date;
}

type CourseRow = { id: string; title: string; description: string; created_at: Date };

function toCourse(row: CourseRow): Course {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    createdAt: row.created_at,
  };
}

/** Repository for the `courses` table. All access goes through Prisma. */
export const courseRepository = {
  /** List every course, ordered by title. */
  async findAll(): Promise<Course[]> {
    const rows = await prisma.courses.findMany({ orderBy: { title: 'asc' } });
    return rows.map(toCourse);
  },

  /** Find a single course by its UUID. */
  async findById(id: string): Promise<Course | null> {
    const row = await prisma.courses.findUnique({ where: { id } });
    return row ? toCourse(row) : null;
  },

  /** Insert a new course and return the created row. */
  async create(data: { title: string; description: string }): Promise<Course> {
    const row = await prisma.courses.create({ data });
    return toCourse(row);
  },
};