-- db/seed.sql — Re-runnable seed for Workshop House PostgreSQL
-- FK order: users → courses → sessions → enrollments → attendance/completions
-- ON CONFLICT prevents duplicates; no TRUNCATE.

-- 1. Users (email UNIQUE; password hash via argon2id)
INSERT INTO users (id, name, email, password_hash, role, created_at) VALUES
 ('00000000-0000-0000-0000-000000000001'::uuid,'Clara Coordinator','coordinator@workshophouse.test','$argon2id$v=19$m=65536,t=3,p=4$bByN26S8FbEg2fjGjkSY2Q$Co2qSYMmNv4VdPu+enVU2qepqqFYISg1a5RNkyMCitY','coordinator',NOW()),
 ('00000000-0000-0000-0000-000000000002'::uuid,'Alice Trainer','alice.trainer@workshophouse.test','$argon2id$v=19$m=65536,t=3,p=4$bByN26S8FbEg2fjGjkSY2Q$Co2qSYMmNv4VdPu+enVU2qepqqFYISg1a5RNkyMCitY','trainer',NOW()),
 ('00000000-0000-0000-0000-000000000003'::uuid,'Bob Trainer','bob.trainer@workshophouse.test','$argon2id$v=19$m=65536,t=3,p=4$bByN26S8FbEg2fjGjkSY2Q$Co2qSYMmNv4VdPu+enVU2qepqqFYISg1a5RNkyMCitY','trainer',NOW()),
 ('00000000-0000-0000-0000-000000000004'::uuid,'Charlie Learner','charlie.learner@workshophouse.test','$argon2id$v=19$m=65536,t=3,p=4$bByN26S8FbEg2fjGjkSY2Q$Co2qSYMmNv4VdPu+enVU2qepqqFYISg1a5RNkyMCitY','learner',NOW()),
 ('00000000-0000-0000-0000-000000000005'::uuid,'Diana Learner','diana.learner@workshophouse.test','$argon2id$v=19$m=65536,t=3,p=4$bByN26S8FbEg2fjGjkSY2Q$Co2qSYMmNv4VdPu+enVU2qepqqFYISg1a5RNkyMCitY','learner',NOW()),
 ('00000000-0000-0000-0000-000000000006'::uuid,'Evan Learner','evan.learner@workshophouse.test','$argon2id$v=19$m=65536,t=3,p=4$bByN26S8FbEg2fjGjkSY2Q$Co2qSYMmNv4VdPu+enVU2qepqqFYISg1a5RNkyMCitY','learner',NOW()),
 ('00000000-0000-0000-0000-000000000007'::uuid,'Fiona Learner','fiona.learner@workshophouse.test','$argon2id$v=19$m=65536,t=3,p=4$bByN26S8FbEg2fjGjkSY2Q$Co2qSYMmNv4VdPu+enVU2qepqqFYISg1a5RNkyMCitY','learner',NOW()),
 ('00000000-0000-0000-0000-000000000008'::uuid,'George Learner','george.learner@workshophouse.test','$argon2id$v=19$m=65536,t=3,p=4$bByN26S8FbEg2fjGjkSY2Q$Co2qSYMmNv4VdPu+enVU2qepqqFYISg1a5RNkyMCitY','learner',NOW())
ON CONFLICT (email) DO NOTHING;

-- 2. Courses
INSERT INTO courses (id, title, description, created_at) VALUES
 ('00000000-0000-0000-0000-000000000010'::uuid,'Chunky Knitting for Beginners','A hands-on introduction to hand knitting, with wool and wooden needles provided.',NOW()),
 ('00000000-0000-0000-0000-000000000011'::uuid,'Stained Glass Suncatchers','Cut, foil and solder a small colorful stained glass piece to take home.',NOW())
ON CONFLICT DO NOTHING;



-- 3. Sessions (FK: course_id->courses, trainer_id->users)
INSERT INTO sessions (id, course_id, trainer_id, starts_at, ends_at, room, capacity, resource_url, created_at) SELECT v.id, v.c, v.t, v.s, v.e, v.r, v.cp, v.rl, NOW() FROM (VALUES
 ('00000000-0000-0000-0000-000000000020'::uuid, '00000000-0000-0000-0000-000000000010'::uuid, '00000000-0000-0000-0000-000000000002'::uuid, NOW()- INTERVAL '2 days', NOW()+ INTERVAL '4 hours', 'Studio A', 10, 'https://example.org/#past-lab'),
 ('00000000-0000-0000-0000-000000000021'::uuid, '00000000-0000-0000-0000-000000000011'::uuid, '00000000-0000-0000-0000-000000000003'::uuid, NOW()+ INTERVAL '1 day', NOW()+ INTERVAL '3 days', 'Glass Studio', 2, 'https://example.org/#full-session'),
 ('00000000-0000-0000-0000-000000000022'::uuid, '00000000-0000-0000-0000-000000000010'::uuid, '00000000-0000-0000-0000-000000000002'::uuid, NOW()+ INTERVAL '3 days', NOW()+ INTERVAL '3 days 4 hours', 'Craft Hall', 4, 'https://example.org/#near-full'),
 ('00000000-0000-0000-0000-000000000023'::uuid, '00000000-0000-0000-0000-000000000011'::uuid, '00000000-0000-0000-0000-000000000003'::uuid, NOW()+ INTERVAL '7 days', NOW()+ INTERVAL '7 days 4 hours', 'Studio B', 20, 'https://example.org/#upcoming')) AS v(id,c,t,s,e,r,cp,rl)
ON CONFLICT DO NOTHING;



-- 4. Enrollments (unique on session_id+learner_id)
INSERT INTO enrollments (id, session_id, learner_id, status, enrolled_at, checkin_code) VALUES
 ('00000000-0000-0000-0000-000000000100'::uuid, '00000000-0000-0000-0000-000000000020'::uuid, '00000000-0000-0000-0000-000000000004'::uuid, 'active', NOW()- INTERVAL '1 day', 'ABCDEFGH'),
 ('00000000-0000-0000-0000-000000000101'::uuid, '00000000-0000-0000-0000-000000000020'::uuid, '00000000-0000-0000-0000-000000000005'::uuid, 'active', NOW()- INTERVAL '1 day', 'IJKLMNOP'),
 ('00000000-0000-0000-0000-000000000102'::uuid, '00000000-0000-0000-0000-000000000022'::uuid, '00000000-0000-0000-0000-000000000006'::uuid, 'active', NOW()- INTERVAL '2 days', 'QRSTUVWX'),
 ('00000000-0000-0000-0000-000000000103'::uuid, '00000000-0000-0000-0000-000000000022'::uuid, '00000000-0000-0000-0000-000000000005'::uuid, 'cancelled', NOW()- INTERVAL '2 days', 'MNOPQRST'),
 ('00000000-0000-0000-0000-000000000104'::uuid, '00000000-0000-0000-0000-000000000023'::uuid, '00000000-0000-0000-0000-000000000004'::uuid, 'active', NOW()+ INTERVAL '1 day', 'ABCDEF01')
ON CONFLICT (session_id, learner_id) DO NOTHING;

-- 5. Attendance (marked_by is NOT NULL: trainer marks manually, learner checks in by code)
INSERT INTO attendance (enrollment_id, status, method, marked_by, marked_at) VALUES
 ('00000000-0000-0000-0000-000000000100'::uuid, 'attended', 'manual', '00000000-0000-0000-0000-000000000002'::uuid, NOW()- INTERVAL '1 day'),
 ('00000000-0000-0000-0000-000000000101'::uuid, 'attended', 'code',   '00000000-0000-0000-0000-000000000005'::uuid, NOW()- INTERVAL '1 day')
ON CONFLICT (enrollment_id) DO NOTHING;

-- 6. Announcements (fixed id so re-running the seed never duplicates it)
INSERT INTO announcements (id, session_id, author_id, body, created_at) VALUES
 ('00000000-0000-0000-0000-000000000200'::uuid, '00000000-0000-0000-0000-000000000020'::uuid, '00000000-0000-0000-0000-000000000002'::uuid, 'Welcome everyone! Bring knitting needles for Chunky Knitting.', NOW())
ON CONFLICT (id) DO NOTHING;

-- 7. User preferences
INSERT INTO user_preferences (user_id, text_scale, high_contrast, reduced_motion, shortcuts_enabled)
SELECT u.id, '100'::text, FALSE, FALSE, TRUE FROM users u WHERE u.role IN ('coordinator','trainer','learner')
ON CONFLICT (user_id) DO NOTHING;

