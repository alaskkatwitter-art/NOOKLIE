CREATE TRIGGER IF NOT EXISTS d1_follow_notification
AFTER INSERT ON follows
BEGIN
  INSERT INTO d1_notification_events(target_id,actor_id,kind,phrase,href,source_key)
  SELECT NEW.following_id,NEW.follower_id,'follows','começou a seguir você.',
    '/perfil/'||p.username,'follow:'||lower(hex(randomblob(16)))
  FROM profiles p WHERE p.id=NEW.follower_id;
END;

-- Public profiles turn the request into a follow in the same write.
CREATE TRIGGER IF NOT EXISTS d1_follow_request_notification
AFTER INSERT ON follow_requests
WHEN EXISTS(SELECT 1 FROM profiles WHERE id=NEW.target_id AND is_private=1)
BEGIN
  INSERT INTO d1_notification_events(target_id,actor_id,kind,phrase,href,source_key)
  VALUES(NEW.target_id,NEW.requester_id,'follow_requests','pediu para seguir seu perfil privado.',
    '/solicitacoes','follow-request:'||lower(hex(randomblob(16))));
END;
