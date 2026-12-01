CREATE TABLE recruitment_access (
  department_id TEXT PRIMARY KEY REFERENCES departments(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES auth_accounts(id) ON DELETE CASCADE
) STRICT;

CREATE INDEX recruitment_access_user ON recruitment_access(user_id);
