CREATE TABLE reader_policy_documents (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind IN ('rules','terms','guide')),
  title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 160),
  category TEXT NOT NULL DEFAULT '' CHECK(length(category)<=80),
  draft TEXT NOT NULL CHECK(length(draft)<=50000),
  revision INTEGER NOT NULL DEFAULT 1,
  updated_by TEXT NOT NULL REFERENCES auth_accounts(id),
  published_title TEXT,
  published_category TEXT,
  published_body TEXT,
  published_at TEXT
) STRICT;

CREATE INDEX reader_guides_list ON reader_policy_documents(kind,published_at DESC,id) WHERE published_at IS NOT NULL;
