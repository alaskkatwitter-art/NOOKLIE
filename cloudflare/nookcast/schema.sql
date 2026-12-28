CREATE TABLE IF NOT EXISTS nookcast_calls(
 id TEXT PRIMARY KEY REFERENCES stories(id) ON DELETE CASCADE,
 owner TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
 title TEXT NOT NULL, pitch TEXT NOT NULL, roles TEXT NOT NULL, questions TEXT NOT NULL,
 opened INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS nookcast_owner ON nookcast_calls(owner,created);
CREATE INDEX IF NOT EXISTS nookcast_open ON nookcast_calls(opened,created);
CREATE TABLE IF NOT EXISTS nookcast_entries(
 id TEXT PRIMARY KEY, story TEXT NOT NULL REFERENCES nookcast_calls(id) ON DELETE CASCADE,
 applicant TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
 role INTEGER NOT NULL, name TEXT NOT NULL, answers TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','yes','no')),
 created INTEGER NOT NULL, UNIQUE(story,applicant)
) STRICT;
CREATE INDEX IF NOT EXISTS nookcast_slots ON nookcast_entries(story,status,role);
CREATE INDEX IF NOT EXISTS nookcast_mine ON nookcast_entries(applicant,created);
