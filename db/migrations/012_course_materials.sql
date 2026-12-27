-- Migration 012: course-level materials; files live in the database so deploys keep them
CREATE TABLE IF NOT EXISTS course_materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('guide', 'preparation', 'tools', 'image', 'video', 'document', 'link')),
  title TEXT NOT NULL,
  description TEXT,
  url TEXT,
  file_name TEXT,
  mime_type TEXT,
  file_data BYTEA,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS course_materials_course_idx ON course_materials (course_id, kind, sort_order);

-- Remove placeholder links left by the old demo data
UPDATE sessions SET resource_url = NULL WHERE resource_url ~* '^https?://(www\.)?example\.(org|com|net)';
