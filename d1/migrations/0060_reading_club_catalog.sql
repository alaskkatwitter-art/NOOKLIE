ALTER TABLE writing_clubs ADD COLUMN discoverable INTEGER NOT NULL DEFAULT 0 CHECK (discoverable IN (0,1));
ALTER TABLE writing_clubs ADD COLUMN cover_key TEXT;
CREATE INDEX writing_clubs_discoverable ON writing_clubs(discoverable, name COLLATE NOCASE, id) WHERE discoverable=1;
