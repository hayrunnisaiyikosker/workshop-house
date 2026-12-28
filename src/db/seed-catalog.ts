// Adds sample workshops without deleting anything. Safe to run twice: courses match by title.
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import argon2 from 'argon2';
import { pool } from './pool.js';
import { generateCheckinCode } from '../services/enrollment.js';

const TRAINERS = [
  ['Selin Arda', 'selin.arda', 'Potter who teaches wheel throwing and hand building.', 'Pottery,Glazing'],
  ['Mert Kaya', 'mert.kaya', 'Woodworker and jewellery maker with a love of simple hand tools.', 'Woodworking,Jewellery'],
  ['Lara Demir', 'lara.demir', 'Photographer and writing facilitator.', 'Photography,Creative Writing'],
] as const;

// title, description, price (TRY), room (null = online), trainer index, days ahead, hour, seats, full
type Item = [string, string, number, string | null, number, number, number, number, boolean?];
const COURSES: Item[] = [
  ['Wheel-Thrown Pottery Basics', 'Centre clay on the wheel and throw your first bowls.', 850, 'Clay Room', 0, 5, 10, 8],
  ['Silver Ring Making', 'Saw, shape and solder a simple silver ring.', 1200, 'Metal Bench', 1, 8, 14, 6],
  ['Spoon Carving in Wood', 'Carve a wooden spoon with a knife and gouge.', 700, 'Wood Shop', 1, 12, 11, 8],
  ['Phone Photography for Makers', 'Light and compose clear photos of handmade work.', 0, null, 2, 6, 19, 25],
  ['Creative Writing: Short Stories', 'Guided prompts and gentle feedback on short fiction.', 300, null, 2, 9, 18, 15],
  ['Children’s Clay Animals', 'Ages 6 to 10 build small animals from air-dry clay.', 250, 'Studio A', 0, 10, 11, 10],
  ['Family Printmaking Morning', 'Adults and children print cards together.', 400, 'Craft Hall', 0, 16, 10, 12],
  ['Winter Wreath Making', 'Build a seasonal wreath from dried and fresh greenery.', 600, 'Craft Hall', 1, 3, 15, 1, true],
  ['Watercolour Sketching Walk', 'Loose sketching and colour notes, outdoors.', 0, 'Garden', 2, 20, 13, 14],
];

export async function seedCatalog(): Promise<number> {
  const client = await pool.connect();
  let added = 0;
  try {
    await client.query('BEGIN');
    // These accounts get a random password; a coordinator issues a link if one should sign in
    const user = async (name: string, local: string, role: string, bio: string | null, skills: string[]) => {
      const email = `${local}@catalog.invalid`;
      const found = await client.query<{ id: string }>('SELECT id FROM users WHERE email = $1', [email]);
      if (found.rows[0]) return found.rows[0].id;
      const hash = await argon2.hash(crypto.randomBytes(32).toString('hex'));
      const res = await client.query<{ id: string }>(
        'INSERT INTO users (name, email, password_hash, role, bio, skills) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',
        [name, email, hash, role, bio, skills]
      );
      return res.rows[0]!.id;
    };
    const trainers: string[] = [];
    for (const [name, local, bio, skills] of TRAINERS) {
      trainers.push(await user(name, local, 'trainer', bio, skills.split(',')));
    }
    for (const [title, description, price, room, t, days, hour, seats, full] of COURSES) {
      const exists = await client.query('SELECT 1 FROM courses WHERE title = $1', [title]);
      if (exists.rows.length > 0) continue;
      const course = await client.query<{ id: string }>(
        'INSERT INTO courses (title, description, price_try) VALUES ($1,$2,$3) RETURNING id',
        [title, description, price]
      );
      const session = await client.query<{ id: string }>(
        `INSERT INTO sessions (course_id, trainer_id, starts_at, ends_at, room, capacity, delivery_mode)
         VALUES ($1, $2, date_trunc('day', NOW()) + make_interval(days => $3, hours => $4),
                 date_trunc('day', NOW()) + make_interval(days => $3, hours => $4 + 2), $5, $6, $7)
         RETURNING id`,
        [course.rows[0]!.id, trainers[t], days, hour, room ?? 'Online', seats, room ? 'in_person' : 'online']
      );
      if (full) {
        const learner = await user('Sample Learner', 'sample.learner', 'learner', null, []);
        await client.query(
          "INSERT INTO enrollments (session_id, learner_id, status, checkin_code) VALUES ($1,$2,'active',$3)",
          [session.rows[0]!.id, learner, generateCheckinCode()]
        );
      }
      added++;
    }
    await client.query('COMMIT');
    return added;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  seedCatalog()
    .then((n) => console.log(`Added ${n} sample course(s).`))
    .finally(() => pool.end());
}
