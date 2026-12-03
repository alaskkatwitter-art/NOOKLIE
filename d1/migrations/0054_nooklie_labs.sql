CREATE TABLE IF NOT EXISTS nooklie_experiment_releases (
  experiment TEXT PRIMARY KEY CHECK(experiment IN ('hidden','letters','collection','studio')),
  released INTEGER NOT NULL CHECK(released IN (0,1))
) STRICT;
INSERT OR IGNORE INTO nooklie_experiment_releases VALUES ('hidden',1),('letters',0),('collection',0),('studio',0);

CREATE TABLE IF NOT EXISTS nooklie_experiment_choices (
  user_id TEXT NOT NULL REFERENCES auth_accounts(id) ON DELETE CASCADE,
  experiment TEXT NOT NULL REFERENCES nooklie_experiment_releases(experiment),
  PRIMARY KEY (user_id,experiment)
) STRICT;

CREATE TABLE IF NOT EXISTS nooklie_lab_feedback (
  user_id TEXT NOT NULL REFERENCES auth_accounts(id) ON DELETE CASCADE,
  experiment TEXT NOT NULL REFERENCES nooklie_experiment_releases(experiment),
  rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
  body TEXT NOT NULL CHECK(length(body)<=1000),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (user_id,experiment)
) STRICT;

CREATE TABLE IF NOT EXISTS nooklie_suggestions (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES auth_accounts(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 3 AND 100),
  body TEXT NOT NULL CHECK(length(trim(body)) BETWEEN 10 AND 1500),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','review','planned','building','implemented','declined')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) STRICT;
CREATE INDEX IF NOT EXISTS nooklie_suggestions_owner ON nooklie_suggestions(owner_id,created_at);
CREATE INDEX IF NOT EXISTS nooklie_suggestions_status ON nooklie_suggestions(status,created_at);
CREATE TABLE IF NOT EXISTS nooklie_suggestion_votes (
  suggestion_id TEXT NOT NULL REFERENCES nooklie_suggestions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES auth_accounts(id) ON DELETE CASCADE,
  PRIMARY KEY (suggestion_id,user_id)
) STRICT;
CREATE INDEX IF NOT EXISTS nooklie_suggestion_votes_user ON nooklie_suggestion_votes(user_id);

CREATE TABLE IF NOT EXISTS nooklie_letter_preferences (
  user_id TEXT PRIMARY KEY REFERENCES auth_accounts(id) ON DELETE CASCADE
) STRICT;
CREATE TABLE IF NOT EXISTS nooklie_letters (
  message_id TEXT PRIMARY KEY REFERENCES chat_messages(id) ON DELETE CASCADE,
  paper TEXT NOT NULL CHECK(paper IN ('linen','moon')),
  seal TEXT NOT NULL CHECK(seal IN ('cloud','rose')),
  envelope TEXT NOT NULL CHECK(envelope IN ('classic','star'))
) STRICT;

CREATE TABLE IF NOT EXISTS nooklie_collectibles (
  user_id TEXT NOT NULL REFERENCES auth_accounts(id) ON DELETE CASCADE,
  item TEXT NOT NULL CHECK(item IN ('moon','rose','star','ring','sky')),
  PRIMARY KEY (user_id,item)
) STRICT;

CREATE TABLE IF NOT EXISTS nooklie_collection_profile (
  user_id TEXT PRIMARY KEY REFERENCES auth_accounts(id) ON DELETE CASCADE,
  frame INTEGER NOT NULL DEFAULT 0 CHECK(frame IN (0,1)),
  background INTEGER NOT NULL DEFAULT 0 CHECK(background IN (0,1))
) STRICT;

CREATE TABLE IF NOT EXISTS nooklie_studio_cards (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES nookdocs_documents(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('character','event','inspiration','relationship')),
  title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 100),
  body TEXT NOT NULL CHECK(length(body)<=2500),
  event_date TEXT,
  image TEXT,
  source_id TEXT REFERENCES nooklie_studio_cards(id) ON DELETE CASCADE,
  target_id TEXT REFERENCES nooklie_studio_cards(id) ON DELETE CASCADE,
  relationship TEXT CHECK(relationship IN ('parent','other')),
  revision INTEGER NOT NULL DEFAULT 1,
  CHECK ((kind='relationship')=(source_id IS NOT NULL AND target_id IS NOT NULL AND relationship IS NOT NULL)),
  CHECK (source_id IS NULL OR source_id<>target_id)
) STRICT;
CREATE INDEX IF NOT EXISTS nooklie_studio_documents ON nooklie_studio_cards(document_id,kind,id);
CREATE INDEX IF NOT EXISTS nooklie_studio_source ON nooklie_studio_cards(source_id);
CREATE INDEX IF NOT EXISTS nooklie_studio_target ON nooklie_studio_cards(target_id);
CREATE UNIQUE INDEX IF NOT EXISTS nooklie_studio_parents ON nooklie_studio_cards(source_id,target_id) WHERE relationship='parent';

CREATE TRIGGER IF NOT EXISTS nooklie_collect_suggestion AFTER UPDATE OF status ON nooklie_suggestions
WHEN NEW.status IN ('review','planned','building','implemented')
BEGIN
  INSERT OR IGNORE INTO nooklie_collectibles VALUES (NEW.owner_id,'rose'),(NEW.owner_id,'ring');
END;

CREATE TRIGGER IF NOT EXISTS nooklie_collect_studio AFTER INSERT ON nooklie_studio_cards
WHEN NEW.kind='character'
BEGIN
  INSERT OR IGNORE INTO nooklie_collectibles
  SELECT owner_id,'moon' FROM nookdocs_documents WHERE id=NEW.document_id;
  INSERT OR IGNORE INTO nooklie_collectibles
  SELECT owner_id,'sky' FROM nookdocs_documents WHERE id=NEW.document_id;
END;

CREATE TRIGGER IF NOT EXISTS nooklie_collect_letter AFTER INSERT ON nooklie_letters
BEGIN
  INSERT OR IGNORE INTO nooklie_collectibles
  SELECT p.user_id,'star' FROM chat_messages m JOIN profiles p ON p.id=m.sender_id WHERE m.id=NEW.message_id;
  UPDATE user_notifications SET notification_type='literary_letter',title='Uma carta chegou',
    body='Abra seu Correio Literário para ler.',href='/labs/correio'
  WHERE source_key='chat-message:'||NEW.message_id;
END;

CREATE INDEX IF NOT EXISTS nooklie_story_reach ON story_daily_engagement(story_id,activity_day,reader_id);
