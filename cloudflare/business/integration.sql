CREATE TABLE IF NOT EXISTS nookbusiness_settings(
 user_id TEXT PRIMARY KEY REFERENCES auth_accounts(id) ON DELETE CASCADE,
 profile_theme TEXT NOT NULL DEFAULT '', app_theme TEXT NOT NULL DEFAULT '',
 radar TEXT NOT NULL DEFAULT '[]', alerts TEXT NOT NULL DEFAULT '{}', notes TEXT NOT NULL DEFAULT '{}'
) STRICT;
