CREATE TABLE IF NOT EXISTS reader_ai_filters (
  user_id TEXT PRIMARY KEY NOT NULL REFERENCES auth_accounts(id) ON DELETE CASCADE
) STRICT;

CREATE TABLE IF NOT EXISTS christmas_badge_positions (
  story_id TEXT PRIMARY KEY NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
  position TEXT NOT NULL CHECK (position IN ('top', 'bottom'))
) STRICT;

CREATE TABLE IF NOT EXISTS donation_supporters (
  user_id TEXT PRIMARY KEY NOT NULL REFERENCES auth_accounts(id) ON DELETE CASCADE,
  confirmed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) STRICT;

CREATE TRIGGER IF NOT EXISTS d1_thank_donation_supporter AFTER INSERT ON donation_supporters
BEGIN
  INSERT INTO user_notifications(id,user_id,notification_type,title,body,href,source_key)
    SELECT lower(hex(randomblob(16))),p.user_id,'donation','Obrigada por apoiar o Nooklie!',
      '@' || p.username || ', obrigada por contribuir com o Nooklie. Seu apoio ajuda a manter nosso espaço de leitura e escrita no ar. O selo Apoio ao Nooklie já está no seu perfil.',
      '/perfil/' || p.username,'donation-supporter'
    FROM profiles p WHERE p.user_id=NEW.user_id;
END;

CREATE VIEW IF NOT EXISTS reader_hidden_notifications AS
SELECT n.id FROM user_notifications n JOIN reader_ai_filters f ON f.user_id=n.user_id
JOIN stories s ON s.id=CASE
  WHEN n.href LIKE '/historia/%' THEN substr(n.href,11,36)
  WHEN n.href LIKE '/capitulo/%' THEN
    (SELECT c.story_id FROM chapters c WHERE c.id=substr(n.href,11,36))
END
WHERE s.story_kind<>'original' AND (s.work_has_ai=1 OR s.cover_has_ai=1);
