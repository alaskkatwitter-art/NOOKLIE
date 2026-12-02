CREATE TABLE donation_months (
  month TEXT PRIMARY KEY,
  total_cents INTEGER NOT NULL CHECK(total_cents BETWEEN 0 AND 100000000),
  updated_by TEXT NOT NULL REFERENCES auth_accounts(id),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) STRICT;
