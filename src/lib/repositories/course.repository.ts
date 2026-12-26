import { prisma } from '../../db/prisma.js';

export interface Course {
  id: string;
  title: string;
  description: string;
  imageUrl: string | null;
  createdAt: Date;
}

export interface CourseWithSessionCount extends Course {
  sessionCount: number;
}

type CourseRow = {
  id: string;
  title: string;
  description: string;
  image_url: string | null;
  created_at: Date;
};

function toCourse(row: CourseRow): Course {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    imageUrl: row.image_url ?? null,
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

  /** List every course with the number of sessions that belong to it. */
  async findAllWithSessionCount(): Promise<CourseWithSessionCount[]> {
    const [rows, counts] = await Promise.all([
      prisma.courses.findMany({ orderBy: { title: 'asc' } }),
      prisma.sessions.groupBy({ by: ['course_id'], _count: { _all: true } }),
    ]);
    const byCourse = new Map(counts.map((c) => [c.course_id, c._count._all]));
    return rows.map((row) => ({ ...toCourse(row), sessionCount: byCourse.get(row.id) ?? 0 }));
  },

  /** Find a single course by its UUID. */
  async findById(id: string): Promise<Course | null> {
    const row = await prisma.courses.findUnique({ where: { id } });
    return row ? toCourse(row) : null;
  },

  /** Insert a new course and return the created row. */
  async create(data: { title: string; description: string; imageUrl?: string | null }): Promise<Course> {
    const row = await prisma.courses.create({
      data: {
        title: data.title,
        description: data.description,
        image_url: data.imageUrl ?? null,
      },
    });
    return toCourse(row);
  },

  /** Update a course; returns null when the id does not exist. */
  async update(
    id: string,
    data: { title: string; description: string; imageUrl?: string | null }
  ): Promise<Course | null> {
    const updateData: { title: string; description: string; image_url?: string | null } = {
      title: data.title,
      description: data.description,
    };
    if (data.imageUrl !== undefined) {
      updateData.image_url = data.imageUrl;
    }
    const result = await prisma.courses.updateMany({ where: { id }, data: updateData });
    if (result.count === 0) return null;
    return courseRepository.findById(id);
  },

  /** Count the sessions that belong to a course. */
  async countSessions(id: string): Promise<number> {
    return prisma.sessions.count({ where: { course_id: id } });
  },

  /** Delete a course; returns false when the id does not exist. */
  async delete(id: string): Promise<boolean> {
    const result = await prisma.courses.deleteMany({ where: { id } });
    return result.count > 0;
  },
};
