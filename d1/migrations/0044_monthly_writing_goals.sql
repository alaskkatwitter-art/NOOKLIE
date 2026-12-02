CREATE TABLE monthly_writing_goals (
  user_id TEXT NOT NULL REFERENCES auth_accounts(id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  words_goal INTEGER NOT NULL CHECK(words_goal BETWEEN 0 AND 1000000),
  words_written INTEGER NOT NULL CHECK(words_written BETWEEN 0 AND 1000000),
  stories_goal INTEGER NOT NULL CHECK(stories_goal BETWEEN 0 AND 1000),
  PRIMARY KEY(user_id,month)
) STRICT;
