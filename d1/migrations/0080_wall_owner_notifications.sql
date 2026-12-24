CREATE TRIGGER IF NOT EXISTS d1_wall_owner_message_notice AFTER INSERT ON profile_wall_messages
BEGIN
  INSERT INTO d1_notification_events(target_id, actor_id, kind, phrase, href, source_key)
  SELECT wall.id, NEW.author_id, 'wall_message', 'publicou no seu mural.',
    '/perfil/' || wall.username || '?mural=' || NEW.id, 'wall-message:' || NEW.id
  FROM profiles wall WHERE wall.id = NEW.profile_id;
END;

CREATE TRIGGER IF NOT EXISTS d1_wall_owner_reply_notice AFTER INSERT ON profile_wall_replies
BEGIN
  INSERT INTO d1_notification_events(target_id, actor_id, kind, phrase, href, source_key)
  SELECT wall.id, NEW.author_id, 'reply', 'comentou no seu mural.',
    '/perfil/' || wall.username || '?mural=' || message.id, 'wall-reply:' || NEW.id
  FROM profile_wall_messages message JOIN profiles wall ON wall.id = message.profile_id
  LEFT JOIN profile_wall_replies parent ON parent.id = NEW.parent_id
  WHERE message.id = NEW.message_id
    AND wall.id <> coalesce(parent.author_id, message.author_id);
END;
