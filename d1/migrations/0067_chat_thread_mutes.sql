CREATE TABLE chat_thread_mutes (
  thread_id TEXT NOT NULL REFERENCES chat_threads(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES auth_accounts(id) ON DELETE CASCADE,
  PRIMARY KEY(thread_id,user_id)
) STRICT;

CREATE INDEX user_notifications_unread_chat_thread
ON user_notifications(user_id,href) WHERE read_at IS NULL AND notification_type='chat_message';
