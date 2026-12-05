ALTER TABLE reading_progress ADD COLUMN hidden_from_home INTEGER NOT NULL DEFAULT 0 CHECK (hidden_from_home IN (0, 1));
