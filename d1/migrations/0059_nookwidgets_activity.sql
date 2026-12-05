CREATE TABLE widget_read_sessions (
  reader_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL,
  chapter_id TEXT NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  story_id TEXT NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
  activity_day TEXT NOT NULL,
  seconds INTEGER NOT NULL CHECK (seconds BETWEEN 1 AND 86400),
  PRIMARY KEY (reader_id, session_id, chapter_id, activity_day)
) WITHOUT ROWID;

CREATE TABLE widget_writing_days (
  user_id TEXT NOT NULL REFERENCES auth_accounts(id) ON DELETE CASCADE,
  activity_day TEXT NOT NULL,
  words INTEGER NOT NULL,
  PRIMARY KEY (user_id, activity_day)
) WITHOUT ROWID;
