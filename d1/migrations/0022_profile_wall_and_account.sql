ALTER TABLE profiles ADD COLUMN pronouns TEXT CHECK (length(pronouns) BETWEEN 1 AND 40);
ALTER TABLE auth_accounts ADD COLUMN deleted_at TEXT;

-- Keep the account identifier for historical and moderation references.
CREATE TRIGGER d1_deleted_account_immutable
BEFORE UPDATE ON auth_accounts WHEN OLD.deleted_at IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'Deleted accounts cannot be reactivated');
END;

CREATE TRIGGER d1_account_delete_cleanup
AFTER UPDATE OF deleted_at ON auth_accounts WHEN OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL
BEGIN
  DELETE FROM browser_push_subscriptions WHERE user_id=NEW.id;
  DELETE FROM profile_themes WHERE user_id=NEW.id;
  UPDATE profiles SET display_name=NULL,bio=NULL,pronouns=NULL,avatar_url=NULL,cover_url=NULL,
    avatar_animation=NULL,cover_animation=NULL,spotify_link=NULL,recovery_key_hash=NULL,
    verified=0,is_official=0,is_private=1,moderation_hidden_at=NEW.deleted_at,pinned_story_id=NULL
    WHERE user_id=NEW.id;
END;

CREATE TABLE profile_wall_replies (
  id TEXT PRIMARY KEY NOT NULL,
  message_id TEXT NOT NULL REFERENCES profile_wall_messages(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  parent_id TEXT,
  body TEXT NOT NULL CHECK (length(trim(body)) BETWEEN 1 AND 2000),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (id,message_id),
  FOREIGN KEY (parent_id,message_id) REFERENCES profile_wall_replies(id,message_id) ON DELETE CASCADE
) STRICT;

CREATE INDEX profile_wall_replies_message_idx ON profile_wall_replies(message_id,created_at,id);
CREATE INDEX profile_wall_replies_parent_idx ON profile_wall_replies(parent_id,message_id);
CREATE INDEX profile_wall_replies_author_idx ON profile_wall_replies(author_id);

CREATE TRIGGER d1_wall_reply_notification AFTER INSERT ON profile_wall_replies
BEGIN
  INSERT INTO d1_notification_events(target_id,actor_id,kind,phrase,href,source_key)
  SELECT coalesce(parent.author_id,m.author_id),NEW.author_id,'reply','respondeu no mural.',
    '/perfil/'||wall.username||'?mural='||m.id,'wall-reply:'||NEW.id
  FROM profile_wall_messages m JOIN profiles wall ON wall.id=m.profile_id
  LEFT JOIN profile_wall_replies parent ON parent.id=NEW.parent_id
  WHERE m.id=NEW.message_id;
END;
