CREATE TABLE application_interviews (
  application_id TEXT PRIMARY KEY NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  reviewer_id TEXT REFERENCES auth_accounts(id) ON DELETE SET NULL,
  prompt TEXT NOT NULL CHECK(length(trim(prompt)) BETWEEN 20 AND 4000),
  due_at TEXT NOT NULL CHECK(julianday(due_at) IS NOT NULL),
  response TEXT CHECK(response IS NULL OR length(trim(response)) BETWEEN 20 AND 8000),
  submitted_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK ((response IS NULL) = (submitted_at IS NULL))
) STRICT;
