CREATE TABLE IF NOT EXISTS entre_nooks_rooms (
  id TEXT PRIMARY KEY NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('club', 'sprint', 'review')),
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  story_id TEXT REFERENCES stories(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 100),
  body TEXT NOT NULL CHECK(length(body) <= 600),
  ends_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  CHECK((kind = 'sprint') = (story_id IS NULL))
) STRICT;

CREATE TABLE IF NOT EXISTS entre_nooks_members (
  room_id TEXT NOT NULL REFERENCES entre_nooks_rooms(id) ON DELETE CASCADE,
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  PRIMARY KEY(room_id, profile_id)
) STRICT;

CREATE INDEX IF NOT EXISTS entre_nooks_rooms_recent ON entre_nooks_rooms(kind, created_at DESC);
CREATE INDEX IF NOT EXISTS entre_nooks_rooms_owner ON entre_nooks_rooms(owner_id, created_at DESC);

CREATE TABLE IF NOT EXISTS entre_nooks_messages (
  id TEXT PRIMARY KEY NOT NULL,
  room_id TEXT REFERENCES entre_nooks_rooms(id) ON DELETE CASCADE,
  week TEXT,
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 1000),
  chapter_id TEXT REFERENCES chapters(id) ON DELETE CASCADE,
  reply_id TEXT REFERENCES entre_nooks_messages(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  CHECK((room_id IS NULL) <> (week IS NULL))
) STRICT;

CREATE INDEX IF NOT EXISTS entre_nooks_messages_room ON entre_nooks_messages(room_id, created_at DESC);
CREATE INDEX IF NOT EXISTS entre_nooks_messages_week ON entre_nooks_messages(week, created_at DESC);
CREATE INDEX IF NOT EXISTS entre_nooks_messages_sender ON entre_nooks_messages(profile_id, created_at DESC);
CREATE INDEX IF NOT EXISTS entre_nooks_month_reading ON story_daily_engagement(reader_id, activity_day);

CREATE TABLE IF NOT EXISTS entre_nooks_news_release (
  slug TEXT PRIMARY KEY NOT NULL,
  published_at TEXT NOT NULL
) STRICT;
