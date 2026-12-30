CREATE TABLE IF NOT EXISTS nookstudio_profiles(
 profile_id TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
 revision INTEGER NOT NULL,
 active TEXT NOT NULL CHECK(length(active)<=115000),
 slots TEXT NOT NULL CHECK(length(slots)<=345010)
) STRICT;
