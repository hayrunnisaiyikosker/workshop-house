import { db } from '../../db/drizzle.js';
import { users } from '../../db/schema.js';
import { eq } from 'drizzle-orm';

export type UserRole = 'learner' | 'trainer' | 'coordinator';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

/** Repository for the `users` table. All access goes through Drizzle. */
export const userRepository = {
  /** List all users with the given role (e.g. all trainers). */
  async findByRole(role: UserRole): Promise<User[]> {
    const rows = await db
      .select({ id: users.id, name: users.name, email: users.email, role: users.role })
      .from(users)
      .where(eq(users.role, role))
      .orderBy(users.name);
    return rows.map((r): User => ({ id: r.id, name: r.name, email: r.email, role: r.role as UserRole }));
  },

  /** Find a single user by its UUID. */
  async findById(id: string): Promise<User | null> {
    const rows = await db
      .select({ id: users.id, name: users.name, email: users.email, role: users.role })
      .from(users)
      .where(eq(users.id, id));
    if (rows.length === 0) return null;
    return {
      id: rows[0]!.id! as string,
      name: rows[0]!.name,
      email: rows[0]!.email,
      role: rows[0]!.role as UserRole,
    };
  },
};