ALTER TABLE nook_posts ADD COLUMN quote_post_id TEXT;
CREATE INDEX nook_posts_quotes_by_author ON nook_posts(user_id, created_at DESC) WHERE quote_post_id IS NOT NULL;

INSERT INTO nook_posts(id, user_id, body, created_at, updated_at, quote_post_id)
SELECT id, user_id, comment, created_at, created_at, post_id
FROM nook_reposts WHERE comment IS NOT NULL
ON CONFLICT(id) DO NOTHING;

CREATE INDEX nook_posts_feed_time ON nook_posts(
  CAST(round(unixepoch(created_at, 'subsec') * 1000) AS INTEGER) DESC, id DESC
) WHERE moderation_hidden_at IS NULL;
CREATE INDEX nook_reposts_feed_time ON nook_reposts(
  CAST(round(unixepoch(created_at, 'subsec') * 1000) AS INTEGER) DESC, id DESC
) WHERE comment IS NULL;
CREATE INDEX nook_saved_posts_user_time ON nook_saved_posts(user_id, created_at DESC, id DESC);
CREATE INDEX nook_saved_replies_user_time ON nook_saved_replies(user_id, created_at DESC, comment_id DESC);

CREATE TRIGGER d1_quote_notification AFTER INSERT ON nook_posts WHEN NEW.quote_post_id IS NOT NULL
BEGIN
 INSERT INTO d1_notification_events(target_id,actor_id,kind,phrase,href,source_key)
 SELECT p.user_id,NEW.user_id,'nook_repost','nooklou seu post com comentário.',
        '/feed?post='||NEW.id,'nook-quote:'||NEW.id
 FROM nook_posts p WHERE p.id=NEW.quote_post_id;
END;
