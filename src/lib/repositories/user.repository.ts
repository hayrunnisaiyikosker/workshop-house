import { prisma } from '../../db/prisma.js';

export type UserRole = 'learner' | 'trainer' | 'coordinator';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

type UserRow = { id: string; name: string; email: string; role: string };

function toUser(row: UserRow): User {
  return { id: row.id, name: row.name, email: row.email, role: row.role as UserRole };
}

/** Repository for the `users` table. All access goes through Prisma. */
export const userRepository = {
  /** List all users with the given role (e.g. all trainers). */
  async findByRole(role: UserRole): Promise<User[]> {
    const rows = await prisma.users.findMany({
      where: { role },
      orderBy: { name: 'asc' },
    });
    return rows.map(toUser);
  },

  /** Find a single user by its UUID. */
  async findById(id: string): Promise<User | null> {
    const row = await prisma.users.findUnique({ where: { id } });
    return row ? toUser(row) : null;
  },
};