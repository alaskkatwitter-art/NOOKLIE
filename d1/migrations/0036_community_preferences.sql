DROP TRIGGER IF EXISTS d1_mural_notification;

DROP TRIGGER IF EXISTS d1_propagate_username_change;
CREATE TRIGGER d1_propagate_username_change
AFTER UPDATE OF username ON auth_accounts WHEN NEW.username<>OLD.username
BEGIN
  DELETE FROM profile_username_aliases WHERE lower(username)=NEW.username;
  INSERT INTO profile_username_aliases(username,profile_id)
    SELECT username,id FROM profiles WHERE user_id=NEW.id AND username<>NEW.username
    ON CONFLICT(username) DO UPDATE SET profile_id=excluded.profile_id;
  UPDATE profiles SET username=NEW.username WHERE user_id=NEW.id;
END;

CREATE TRIGGER d1_claim_username_on_signup
AFTER INSERT ON auth_accounts
BEGIN
  DELETE FROM profile_username_aliases WHERE lower(username)=NEW.username;
END;

CREATE TABLE account_private_preferences (
  user_id TEXT PRIMARY KEY NOT NULL REFERENCES auth_accounts(id) ON DELETE CASCADE,
  age INTEGER CHECK(age BETWEEN 1 AND 120)
) STRICT;

ALTER TABLE profiles ADD COLUMN mood TEXT CHECK(length(mood)<=80);

CREATE TABLE nook_post_revisions (
  revision INTEGER PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES nook_posts(id) ON DELETE CASCADE,
  body TEXT,
  image_url TEXT,
  story_id TEXT,
  news_slug TEXT,
  replaced_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) STRICT;
CREATE INDEX nook_post_revisions_post ON nook_post_revisions(post_id,revision DESC);

CREATE TRIGGER d1_record_post_revision
AFTER UPDATE OF body,image_url,story_id,news_slug ON nook_posts
WHEN OLD.body IS NOT NEW.body OR OLD.image_url IS NOT NEW.image_url
  OR OLD.story_id IS NOT NEW.story_id OR OLD.news_slug IS NOT NEW.news_slug
BEGIN
  INSERT INTO nook_post_revisions(post_id,body,image_url,story_id,news_slug)
  VALUES(OLD.id,OLD.body,OLD.image_url,OLD.story_id,OLD.news_slug);
END;

ALTER TABLE stories ADD COLUMN feedback_preference TEXT NOT NULL DEFAULT ''
  CHECK(feedback_preference IN ('','welcome','declined'));

ALTER TABLE social_stories ADD COLUMN link_url TEXT;
ALTER TABLE social_stories ADD COLUMN poll_question TEXT;
ALTER TABLE social_stories ADD COLUMN poll_options TEXT CHECK(poll_options IS NULL OR
  (json_valid(poll_options) AND json_type(poll_options)='array' AND json_array_length(poll_options) BETWEEN 2 AND 4));
CREATE TABLE social_story_votes (
  story_id TEXT NOT NULL REFERENCES social_stories(id) ON DELETE CASCADE,
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  choice INTEGER NOT NULL CHECK(choice BETWEEN 0 AND 3),
  PRIMARY KEY(story_id,profile_id)
) STRICT;
CREATE INDEX social_story_votes_choice ON social_story_votes(story_id,choice);

CREATE INDEX nook_post_revisions_image ON nook_post_revisions(image_url) WHERE image_url IS NOT NULL;
