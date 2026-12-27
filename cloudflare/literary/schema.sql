CREATE TABLE IF NOT EXISTS literary_settings(
 profile TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
 adult INTEGER NOT NULL CHECK(adult IN(0,1)), enabled INTEGER NOT NULL DEFAULT 0,
 blur INTEGER NOT NULL DEFAULT 1, hidden INTEGER NOT NULL DEFAULT 0, topics TEXT NOT NULL DEFAULT '',
 declared INTEGER NOT NULL DEFAULT(unixepoch()), CHECK(enabled<=adult));
CREATE TABLE IF NOT EXISTS literary_actions(
 profile TEXT REFERENCES profiles(id) ON DELETE CASCADE,
 post TEXT REFERENCES nook_posts(id) ON DELETE CASCADE,
 action TEXT NOT NULL, stamp INTEGER DEFAULT(unixepoch()), PRIMARY KEY(profile,post));
CREATE TABLE IF NOT EXISTS literary_posts(
 post TEXT PRIMARY KEY REFERENCES nook_posts(id) ON DELETE CASCADE,
 category INTEGER NOT NULL, sensitive INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS literary_intent(profile TEXT PRIMARY KEY, category INTEGER NOT NULL, sensitive INTEGER NOT NULL, nonce TEXT, expires INTEGER);
CREATE VIEW IF NOT EXISTS literary_defaults AS SELECT id,
 CASE WHEN story_id IS NOT NULL THEN 1 WHEN news_slug IS NOT NULL OR lower(body) LIKE '%fanfic%' OR lower(body) LIKE '%escrev%' OR lower(body) LIKE '%capítulo%' OR lower(body) LIKE '%capitulo%' OR lower(body) LIKE '%leitura%' OR lower(body) LIKE '%livro%' OR lower(body) LIKE '%história%' OR lower(body) LIKE '%personagem%' OR lower(body) LIKE '%escrita%' OR lower(body) LIKE '%leitor%' OR lower(body) LIKE '%nooklie.app/historia/%' THEN 2 ELSE 7 END category,
 (body LIKE '%+18%' OR body LIKE '%18+%' OR body LIKE '%nsfw%' OR body LIKE '%#smut%' OR body LIKE '%#hot%') sensitive FROM nook_posts;
INSERT OR IGNORE INTO literary_posts SELECT * FROM literary_defaults;
CREATE TRIGGER IF NOT EXISTS literary_assign AFTER INSERT ON nook_posts BEGIN
 INSERT OR IGNORE INTO literary_posts SELECT NEW.id,coalesce(i.category,d.category),max(coalesce(i.sensitive,0),d.sensitive)
 FROM literary_defaults d LEFT JOIN literary_intent i ON i.profile=NEW.user_id AND i.expires>=unixepoch() WHERE d.id=NEW.id;
END;
CREATE TRIGGER IF NOT EXISTS literary_revision AFTER UPDATE OF body ON nook_posts BEGIN
 UPDATE literary_posts SET sensitive=1 WHERE post=NEW.id AND EXISTS(SELECT 1 FROM literary_defaults WHERE id=NEW.id AND sensitive=1);
END;
CREATE VIEW IF NOT EXISTS literary_visibility AS SELECT p.id,m.category,
 (m.sensitive OR coalesce(qm.sensitive,0) OR EXISTS(SELECT 1 FROM stories s WHERE s.id IN(p.story_id,q.story_id) AND s.rating='18')) sensitive
 FROM nook_posts p JOIN literary_posts m ON m.post=p.id LEFT JOIN nook_posts q ON q.id=p.quote_post_id LEFT JOIN literary_posts qm ON qm.post=q.id;
