import { drizzle } from 'drizzle-orm/node-postgres';
import { pool } from './pool.js';
import * as schema from './schema.js';

/**
 * Drizzle ORM client built on top of the existing pg Pool (src/db/pool.ts).
 *
 * This is the ONLY place in the application that imports the Drizzle client.
 * Repositories import `db` from this module; routes and services never import
 * the ORM client directly. The existing `pg` pool (configured from DATABASE_URL
 * via src/config/env.ts) is reused, so no additional connection pool or
 * credentials are introduced.
 */
export const db = drizzle(pool, { schema });

export type DatabaseSchema = typeof schema;
