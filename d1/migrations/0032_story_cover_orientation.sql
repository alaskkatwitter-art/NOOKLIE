ALTER TABLE stories ADD COLUMN cover_orientation TEXT NOT NULL DEFAULT 'portrait'
  CHECK (cover_orientation IN ('portrait', 'landscape'));
