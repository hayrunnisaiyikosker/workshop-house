-- Migration 006: optional participation requirements (not medical data)
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS access_needs TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS access_note TEXT;
