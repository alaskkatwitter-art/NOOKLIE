CREATE TABLE IF NOT EXISTS browser_push_subscriptions (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES auth_accounts(id) ON DELETE CASCADE,
  session_token_hash TEXT NOT NULL UNIQUE REFERENCES auth_sessions(token_hash) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth_secret TEXT NOT NULL
) STRICT;

CREATE INDEX IF NOT EXISTS browser_push_subscriptions_user_idx ON browser_push_subscriptions(user_id);

CREATE TABLE IF NOT EXISTS browser_push_queue (
  subscription_id TEXT PRIMARY KEY NOT NULL REFERENCES browser_push_subscriptions(id) ON DELETE CASCADE,
  queued_at INTEGER NOT NULL DEFAULT (unixepoch()),
  available_at INTEGER NOT NULL DEFAULT (unixepoch()),
  attempts INTEGER NOT NULL DEFAULT 0,
  revision INTEGER NOT NULL DEFAULT 0
) STRICT;

CREATE INDEX IF NOT EXISTS browser_push_queue_available_idx ON browser_push_queue(available_at);

CREATE TRIGGER IF NOT EXISTS enqueue_browser_notification
AFTER INSERT ON user_notifications
WHEN NEW.read_at IS NULL
  AND coalesce((SELECT value FROM d1_runtime_flags WHERE key='suppress_notifications'),'0')='0'
BEGIN
  INSERT INTO browser_push_queue(subscription_id)
  SELECT s.id FROM browser_push_subscriptions s
    JOIN auth_sessions a ON a.token_hash=s.session_token_hash
    WHERE s.user_id=NEW.user_id AND julianday(a.expires_at)>julianday('now')
  ON CONFLICT(subscription_id) DO UPDATE SET queued_at=excluded.queued_at, revision=revision+1;
END;
