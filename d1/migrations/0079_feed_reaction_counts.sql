CREATE INDEX IF NOT EXISTS nook_post_reactions_post_emoji
  ON nook_post_reactions(post_id, emoji);
