CREATE TABLE donation_receipts (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES auth_accounts(id) ON DELETE CASCADE,
  mime_type TEXT NOT NULL CHECK(mime_type IN ('image/jpeg','image/png','image/webp','application/pdf')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  reviewed_at TEXT,
  reviewer_id TEXT REFERENCES auth_accounts(id) ON DELETE SET NULL
) STRICT;
CREATE UNIQUE INDEX donation_receipts_pending ON donation_receipts(user_id) WHERE status='pending';
CREATE INDEX donation_receipts_account ON donation_receipts(user_id,created_at DESC);
CREATE INDEX donation_receipts_queue ON donation_receipts(status,created_at);
