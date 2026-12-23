import path from 'node:path';
import { fileURLToPath } from 'node:url';
import argon2 from 'argon2';
import { pool } from './pool.js';
import { runMigrations } from './migrate.js';
import { generateCheckinCode } from '../services/enrollment.js';

export async function seed(): Promise<void> {
  console.log('Running migrations prior to seeding...');
  await runMigrations();

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    console.log('Seeding database with demo data...');

    // Clean existing data
    await client.query(`
      TRUNCATE TABLE 
        attendance, 
        completions, 
        announcements, 
        enrollments, 
        sessions, 
        courses, 
        user_preferences, 
        users 
      RESTART IDENTITY CASCADE;
    `);

    // Standard hash for all demo accounts
    const defaultPassword = 'Password123!';
    const passwordHash = await argon2.hash(defaultPassword);

    // 1. Users (1 coordinator, 2 trainers, 5 learners)
    const usersData = [
      {
        name: 'Clara Coordinator',
        email: 'coordinator@workshophouse.test',
        role: 'coordinator',
      },
      {
        name: 'Alice Trainer',
        email: 'alice.trainer@workshophouse.test',
        role: 'trainer',
        bio: 'Fiber artist and hand-knitting instructor focused on relaxed, beginner-friendly studio sessions.',
        skills: ['Chunky Knitting', 'Natural Fibers', 'Beginner Textiles'],
        avatar_url: '/images/trainers/alice-trainer.jpg',
        show_email: true,
      },
      {
        name: 'Bob Trainer',
        email: 'bob.trainer@workshophouse.test',
        role: 'trainer',
        bio: 'Stained glass maker teaching copper-foil cutting, soldering, and suncatcher design.',
        skills: ['Stained Glass', 'Copper Foil', 'Soldering'],
        avatar_url: '/images/trainers/bob-trainer.jpg',
        show_email: true,
      },
      {
        name: 'Charlie Learner',
        email: 'charlie.learner@workshophouse.test',
        role: 'learner',
      },
      {
        name: 'Diana Learner',
        email: 'diana.learner@workshophouse.test',
        role: 'learner',
      },
      {
        name: 'Evan Learner',
        email: 'evan.learner@workshophouse.test',
        role: 'learner',
      },
      {
        name: 'Fiona Learner',
        email: 'fiona.learner@workshophouse.test',
        role: 'learner',
      },
      {
        name: 'George Learner',
        email: 'george.learner@workshophouse.test',
        role: 'learner',
      },
    ];

    const usersMap = new Map<string, string>(); // email -> id

    for (const u of usersData) {
      const profile = u as {
        name: string;
        email: string;
        role: string;
        bio?: string;
        skills?: string[];
        avatar_url?: string;
        show_email?: boolean;
      };
      const res = await client.query<{ id: string }>(
        `INSERT INTO users (name, email, password_hash, role, bio, skills, avatar_url, show_email)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id`,
        [
          profile.name,
          profile.email,
          passwordHash,
          profile.role,
          profile.bio ?? null,
          profile.skills ?? null,
          profile.avatar_url ?? null,
          profile.show_email ?? false,
        ]
      );
      const userId = res.rows[0]!.id;
      usersMap.set(u.email, userId);

      // Create default user preferences
      await client.query(
        `INSERT INTO user_preferences (user_id, text_scale, high_contrast, reduced_motion, shortcuts_enabled)
         VALUES ($1, '100', false, false, true)`,
        [userId]
      );
    }

    // 2. Courses (2 courses)
    const coursesData = [
      {
        title: 'Chunky Knitting for Beginners',
        description: 'A hands-on introduction to hand knitting, from casting on to finishing your first scarf, with wool and wooden needles provided.',
        image_url: '/images/workshops/knitting.jpg',
      },
      {
        title: 'Stained Glass Suncatchers',
        description: 'Cut, foil and solder a small colorful stained glass piece to take home, with all tools and glass provided.',
        image_url: '/images/workshops/stained-glass.jpg',
      },
    ];

    const courseIds: string[] = [];
    for (const c of coursesData) {
      const res = await client.query<{ id: string }>(
        `INSERT INTO courses (title, description, image_url)
         VALUES ($1, $2, $3)
         RETURNING id`,
        [c.title, c.description, c.image_url]
      );
      courseIds.push(res.rows[0]!.id);
    }

    const course1Id = courseIds[0]!;
    const course2Id = courseIds[1]!;
    const trainerAliceId = usersMap.get('alice.trainer@workshophouse.test')!;
    const trainerBobId = usersMap.get('bob.trainer@workshophouse.test')!;
    const learnerCharlieId = usersMap.get('charlie.learner@workshophouse.test')!;
    const learnerDianaId = usersMap.get('diana.learner@workshophouse.test')!;
    const learnerEvanId = usersMap.get('evan.learner@workshophouse.test')!;
    const learnerFionaId = usersMap.get('fiona.learner@workshophouse.test')!;
    const learnerGeorgeId = usersMap.get('george.learner@workshophouse.test')!;

    // 3. Sessions (past, near-full, full, upcoming) with realistic daytime hours
    const now = new Date();
    function atDaytime(daysOffset: number, startHour: number, durationHours: number): { start: Date; end: Date } {
      const start = new Date(now.getTime() + daysOffset * 24 * 60 * 60 * 1000);
      start.setHours(startHour, 0, 0, 0);
      const end = new Date(start.getTime() + durationHours * 60 * 60 * 1000);
      return { start, end };
    }

    // Past session: 2 days ago, 10:00–14:00
    const { start: pastStart, end: pastEnd } = atDaytime(-2, 10, 4);

    // Full session: tomorrow, 14:00–17:00 (capacity 2, 2 active enrollments)
    const { start: fullStart, end: fullEnd } = atDaytime(1, 14, 3);

    // Near-full session: +3 days, 10:00–13:00 (capacity 4, 3 active enrollments)
    const { start: nearFullStart, end: nearFullEnd } = atDaytime(3, 10, 3);

    // Upcoming session: +7 days, 13:00–17:00 (capacity 20, 1 active enrollment)
    const { start: upcomingStart, end: upcomingEnd } = atDaytime(7, 13, 4);

    const pastSessionRes = await client.query<{ id: string }>(
      `INSERT INTO sessions (course_id, trainer_id, starts_at, ends_at, room, capacity, resource_url)
       VALUES ($1, $2, $3, $4, 'Studio A', 10, 'https://example.org/#past-lab')
       RETURNING id`,
      [course1Id, trainerAliceId, pastStart, pastEnd]
    );
    const pastSessionId = pastSessionRes.rows[0]!.id;

    const fullSessionRes = await client.query<{ id: string }>(
      `INSERT INTO sessions (course_id, trainer_id, starts_at, ends_at, room, capacity, resource_url)
       VALUES ($1, $2, $3, $4, 'Glass Studio', 2, 'https://example.org/#full-session')
       RETURNING id`,
      [course2Id, trainerBobId, fullStart, fullEnd]
    );
    const fullSessionId = fullSessionRes.rows[0]!.id;

    const nearFullSessionRes = await client.query<{ id: string }>(
      `INSERT INTO sessions (course_id, trainer_id, starts_at, ends_at, room, capacity, resource_url)
       VALUES ($1, $2, $3, $4, 'Craft Hall', 4, 'https://example.org/#near-full')
       RETURNING id`,
      [course1Id, trainerAliceId, nearFullStart, nearFullEnd]
    );
    const nearFullSessionId = nearFullSessionRes.rows[0]!.id;

    const upcomingSessionRes = await client.query<{ id: string }>(
      `INSERT INTO sessions (course_id, trainer_id, starts_at, ends_at, room, capacity, resource_url)
       VALUES ($1, $2, $3, $4, 'Studio B', 20, 'https://example.org/#upcoming')
       RETURNING id`,
      [course2Id, trainerBobId, upcomingStart, upcomingEnd]
    );
    const upcomingSessionId = upcomingSessionRes.rows[0]!.id;

    // Helper for random checkin code
    const makeCode = () => generateCheckinCode();

    // 4. Enrollments
    // Past session: Charlie (active, attended), Diana (active, completed)
    const enPastCharlie = await client.query<{ id: string }>(
      `INSERT INTO enrollments (session_id, learner_id, status, checkin_code)
       VALUES ($1, $2, 'active', $3) RETURNING id`,
      [pastSessionId, learnerCharlieId, makeCode()]
    );
    await client.query(
      `INSERT INTO attendance (enrollment_id, status, method, marked_by)
       VALUES ($1, 'attended', 'manual', $2)`,
      [enPastCharlie.rows[0]!.id, trainerAliceId]
    );

    const enPastDiana = await client.query<{ id: string }>(
      `INSERT INTO enrollments (session_id, learner_id, status, checkin_code)
       VALUES ($1, $2, 'active', $3) RETURNING id`,
      [pastSessionId, learnerDianaId, makeCode()]
    );
    await client.query(
      `INSERT INTO attendance (enrollment_id, status, method, marked_by)
       VALUES ($1, 'attended', 'code', $2)`,
      [enPastDiana.rows[0]!.id, trainerAliceId]
    );
    await client.query(
      `INSERT INTO completions (enrollment_id, recorded_by)
       VALUES ($1, $2)`,
      [enPastDiana.rows[0]!.id, trainerAliceId]
    );

    // Full session: capacity 2, Charlie and Diana (2 active) -> 0 seats free
    await client.query(
      `INSERT INTO enrollments (session_id, learner_id, status, checkin_code)
       VALUES ($1, $2, 'active', $3)`,
      [fullSessionId, learnerCharlieId, makeCode()]
    );
    await client.query(
      `INSERT INTO enrollments (session_id, learner_id, status, checkin_code)
       VALUES ($1, $2, 'active', $3)`,
      [fullSessionId, learnerDianaId, makeCode()]
    );

    // Near-full session: capacity 4, Evan, Fiona, George (3 active), Diana (cancelled) -> 1 seat free
    await client.query(
      `INSERT INTO enrollments (session_id, learner_id, status, checkin_code)
       VALUES ($1, $2, 'active', $3)`,
      [nearFullSessionId, learnerEvanId, makeCode()]
    );
    await client.query(
      `INSERT INTO enrollments (session_id, learner_id, status, checkin_code)
       VALUES ($1, $2, 'active', $3)`,
      [nearFullSessionId, learnerFionaId, makeCode()]
    );
    await client.query(
      `INSERT INTO enrollments (session_id, learner_id, status, checkin_code)
       VALUES ($1, $2, 'active', $3)`,
      [nearFullSessionId, learnerGeorgeId, makeCode()]
    );
    await client.query(
      `INSERT INTO enrollments (session_id, learner_id, status, cancelled_at, checkin_code)
       VALUES ($1, $2, 'cancelled', NOW(), $3)`,
      [nearFullSessionId, learnerDianaId, makeCode()]
    );

    // Upcoming session: Charlie enrolled
    await client.query(
      `INSERT INTO enrollments (session_id, learner_id, status, checkin_code)
       VALUES ($1, $2, 'active', $3)`,
      [upcomingSessionId, learnerCharlieId, makeCode()]
    );

    // Announcements
    await client.query(
      `INSERT INTO announcements (session_id, author_id, body)
       VALUES ($1, $2, 'Welcome everyone! Please bring your knitting needles and get ready for a hands-on session with Chunky Knitting for Beginners.')`,
      [nearFullSessionId, trainerAliceId]
    );

    await client.query('COMMIT');
    console.log('Seeding completed successfully!');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Seeding failed:', err);
    throw err;
  } finally {
    client.release();
  }
}

// If executed directly from CLI
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  seed()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}
