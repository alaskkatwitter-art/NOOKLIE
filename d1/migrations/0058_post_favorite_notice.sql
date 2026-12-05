CREATE TRIGGER d1_post_favorite_notification AFTER INSERT ON nook_saved_posts
BEGIN
  INSERT INTO d1_notification_events(target_id,actor_id,kind,phrase,href,source_key)
  SELECT p.user_id,NEW.user_id,'nook_post_favorite','favoritou seu post.','/feed?post='||p.id,
    'post-favorite:'||p.id||':'||NEW.user_id FROM nook_posts p WHERE p.id=NEW.post_id;
END;
