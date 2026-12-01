CREATE TABLE IF NOT EXISTS team_workspace_access (
  user_id TEXT PRIMARY KEY REFERENCES auth_accounts(id) ON DELETE CASCADE,
  granted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) STRICT;
