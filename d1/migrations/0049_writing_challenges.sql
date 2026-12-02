CREATE TABLE writing_challenges (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES profiles(id),
  kind TEXT NOT NULL CHECK(kind IN ('weekly','monthly','special','secret_santa','direct')),
  title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
  prompt TEXT NOT NULL CHECK(length(prompt) BETWEEN 1 AND 5000),
  genre TEXT NOT NULL,
  registration_until TEXT NOT NULL,
  due_at TEXT NOT NULL,
  release_mode TEXT NOT NULL DEFAULT 'individual' CHECK(release_mode IN ('individual','simultaneous')),
  release_at TEXT,
  recipient_id TEXT REFERENCES profiles(id),
  invite_month TEXT,
  declined INTEGER NOT NULL DEFAULT 0 CHECK(declined IN (0,1)),
  draw_status TEXT NOT NULL DEFAULT 'pending' CHECK(draw_status IN ('pending','drawn','insufficient')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(owner_id,invite_month),
  CHECK((kind='direct')=(recipient_id IS NOT NULL AND invite_month IS NOT NULL)),
  CHECK((release_mode='simultaneous')=(release_at IS NOT NULL))
) STRICT;

CREATE INDEX writing_challenge_draw_idx ON writing_challenges(registration_until)
WHERE kind='secret_santa' AND draw_status='pending';

CREATE TABLE writing_challenge_entries (
  challenge_id TEXT NOT NULL REFERENCES writing_challenges(id) ON DELETE CASCADE,
  profile_id TEXT NOT NULL REFERENCES profiles(id),
  assigned_id TEXT REFERENCES profiles(id),
  title TEXT,
  story_id TEXT REFERENCES stories(id) ON DELETE SET NULL,
  release_at TEXT,
  joined_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY(challenge_id,profile_id),
  UNIQUE(challenge_id,assigned_id),
  CHECK(assigned_id IS NULL OR assigned_id<>profile_id)
) STRICT;

CREATE INDEX writing_challenge_entry_profile ON writing_challenge_entries(profile_id,challenge_id);

CREATE TABLE writing_challenge_draws (
  challenge_id TEXT PRIMARY KEY REFERENCES writing_challenges(id),
  assignments TEXT NOT NULL CHECK(json_type(assignments)='object'),
  drawn_at TEXT NOT NULL
) STRICT;

CREATE TRIGGER writing_challenge_draw_apply AFTER INSERT ON writing_challenge_draws
WHEN EXISTS(SELECT 1 FROM writing_challenges WHERE id=NEW.challenge_id AND kind='secret_santa' AND draw_status='pending')
BEGIN
  UPDATE writing_challenge_entries SET assigned_id=(SELECT value FROM json_each(NEW.assignments) WHERE key=profile_id)
    WHERE challenge_id=NEW.challenge_id;
  UPDATE writing_challenges SET draw_status=CASE WHEN EXISTS(SELECT 1 FROM json_each(NEW.assignments)) THEN 'drawn' ELSE 'insufficient' END
    WHERE id=NEW.challenge_id;
  INSERT INTO user_notifications(id,user_id,notification_type,title,body,href,source_key)
    SELECT lower(hex(randomblob(16))),p.user_id,'writing_challenge','Amigo secreto',
      CASE WHEN e.assigned_id IS NULL THEN 'O sorteio precisava de pelo menos duas pessoas inscritas.'
        ELSE 'O sorteio aconteceu. Abra o desafio para ver, em particular, quem você tirou.' END,
      '/desafios?id='||NEW.challenge_id,'secret-santa-draw:'||NEW.challenge_id
    FROM writing_challenge_entries e JOIN profiles p ON p.id=e.profile_id WHERE e.challenge_id=NEW.challenge_id
    ON CONFLICT DO NOTHING;
END;

CREATE TRIGGER writing_secret_santa_schedule_story
AFTER UPDATE OF story_id,release_at ON writing_challenge_entries
WHEN NEW.story_id IS NOT NULL AND NEW.release_at IS NOT NULL
  AND EXISTS(SELECT 1 FROM writing_challenges WHERE id=NEW.challenge_id AND kind='secret_santa')
BEGIN
  UPDATE stories SET release_at=NEW.release_at,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
    WHERE id=NEW.story_id AND author_id=NEW.profile_id;
END;

CREATE TRIGGER writing_direct_challenge_notify
AFTER INSERT ON writing_challenges WHEN NEW.kind='direct'
BEGIN
  INSERT INTO user_notifications(id,user_id,notification_type,title,body,href,source_key)
    SELECT lower(hex(randomblob(16))),p.user_id,'writing_challenge','Você recebeu um desafio de escrita',
      'Abra a proposta para ver o gênero e o tema.','/desafios?id='||NEW.id,'writing-challenge:'||NEW.id
    FROM profiles p WHERE p.id=NEW.recipient_id;
END;
