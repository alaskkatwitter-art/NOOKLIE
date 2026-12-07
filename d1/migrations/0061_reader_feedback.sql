ALTER TABLE profiles ADD COLUMN full_height_cover INTEGER NOT NULL DEFAULT 0 CHECK(full_height_cover IN (0,1));
ALTER TABLE comments ADD COLUMN chapter_media_id TEXT REFERENCES chapter_media(id) ON DELETE SET NULL;
ALTER TABLE support_tickets ADD COLUMN has_attachment INTEGER NOT NULL DEFAULT 0 CHECK(has_attachment IN (0,1));

CREATE TABLE nookroom_claims_new (
  owner_id TEXT NOT NULL REFERENCES nookrooms(owner_id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  mission TEXT NOT NULL CHECK(mission IN ('read','save','write','invite','reading_days','votes')),
  PRIMARY KEY (owner_id,month,mission)
) STRICT;
INSERT INTO nookroom_claims_new SELECT owner_id,month,mission FROM nookroom_claims;
DROP TABLE nookroom_claims;
ALTER TABLE nookroom_claims_new RENAME TO nookroom_claims;

DROP VIEW reader_hidden_notifications;
CREATE VIEW reader_hidden_notifications AS
SELECT n.id FROM user_notifications n JOIN reader_ai_filters f ON f.user_id=n.user_id
JOIN stories s ON s.id=CASE
  WHEN n.href LIKE '/historia/%' THEN substr(n.href,11,36)
  WHEN n.href LIKE '/capitulo/%' THEN
    (SELECT c.story_id FROM chapters c WHERE c.id=substr(n.href,11,36))
END
WHERE s.work_has_ai=1 OR s.cover_has_ai=1;
