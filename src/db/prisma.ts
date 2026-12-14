import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import '../config/env.js'; // loads and validates DATABASE_URL

/**
 * Prisma client for the whole application.
 * Only the repositories in src/lib/repositories import this module;
 * routes and services never touch the ORM directly.
 */
const adapter = new PrismaPg({ connectionString: process.env['DATABASE_URL'] });

export const prisma = new PrismaClient({ adapter });