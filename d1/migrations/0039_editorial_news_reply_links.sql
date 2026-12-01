DROP TRIGGER d1_news_reply_notice;
CREATE TRIGGER d1_news_reply_notice AFTER INSERT ON news_comments WHEN NEW.parent_id IS NOT NULL BEGIN
 INSERT INTO d1_notification_events(target_id,actor_id,kind,phrase,href,source_key)
 SELECT author_id,NEW.author_id,'comment_reply','respondeu ao seu comentário no Jornal Nooklie.',
 CASE WHEN EXISTS(SELECT 1 FROM team_work_items WHERE id=NEW.article_slug AND status='published')
   THEN '/noticias/materia/' ELSE '/noticias/' END
   ||NEW.article_slug||'#comentario-'||NEW.id,'news-reply:'||NEW.id
 FROM news_comments WHERE id=NEW.parent_id AND article_slug=NEW.article_slug AND deleted_at IS NULL;
END;
