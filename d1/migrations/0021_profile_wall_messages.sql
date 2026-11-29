CREATE TABLE profile_wall_messages (
  id TEXT PRIMARY KEY NOT NULL,
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK(length(trim(body)) BETWEEN 1 AND 5000),
  pinned INTEGER NOT NULL DEFAULT 0 CHECK(pinned IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK(profile_id <> author_id)
) STRICT;

CREATE INDEX profile_wall_messages_wall_idx ON profile_wall_messages(profile_id,pinned DESC,created_at DESC,id);
CREATE INDEX profile_wall_messages_author_idx ON profile_wall_messages(author_id);
