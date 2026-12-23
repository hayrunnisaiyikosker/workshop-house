-- Migration 005: Optional course cover image URL
ALTER TABLE courses
  ADD COLUMN IF NOT EXISTS image_url TEXT;
