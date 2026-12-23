CREATE INDEX IF NOT EXISTS nook_posts_visible_quote_target_idx
  ON nook_posts(quote_post_id, user_id)
  WHERE moderation_hidden_at IS NULL AND quote_post_id IS NOT NULL;
