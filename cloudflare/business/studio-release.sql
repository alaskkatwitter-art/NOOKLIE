ALTER TABLE nookstudio_profiles ADD COLUMN published INTEGER NOT NULL DEFAULT 0 CHECK(published IN(0,1));
