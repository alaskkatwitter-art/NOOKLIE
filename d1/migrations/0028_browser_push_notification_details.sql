ALTER TABLE browser_push_queue ADD COLUMN notification_id TEXT;

DROP TRIGGER enqueue_browser_notification;
CREATE TRIGGER enqueue_browser_notification
AFTER INSERT ON user_notifications
WHEN NEW.read_at IS NULL
  AND coalesce((SELECT value FROM d1_runtime_flags WHERE key='suppress_notifications'),'0')='0'
BEGIN
  INSERT INTO browser_push_queue(subscription_id,notification_id)
  SELECT s.id,NEW.id FROM browser_push_subscriptions s
  JOIN auth_sessions a ON a.token_hash=s.session_token_hash
  WHERE s.user_id=NEW.user_id AND julianday(a.expires_at)>julianday('now')
  ON CONFLICT(subscription_id) DO UPDATE SET queued_at=excluded.queued_at,
    notification_id=excluded.notification_id,revision=revision+1;
END;
