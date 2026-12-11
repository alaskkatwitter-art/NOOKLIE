CREATE TABLE entre_nooks_weekly_questions (
  week_start TEXT PRIMARY KEY,
  question TEXT NOT NULL CHECK(length(trim(question)) BETWEEN 1 AND 500),
  updated_by TEXT REFERENCES auth_accounts(id) ON DELETE SET NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) STRICT;
