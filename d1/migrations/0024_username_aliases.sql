CREATE TABLE profile_username_aliases (
  username TEXT PRIMARY KEY NOT NULL,
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE
) STRICT;

CREATE INDEX profile_username_aliases_profile ON profile_username_aliases(profile_id);

CREATE TRIGGER d1_propagate_username_change
AFTER UPDATE OF username ON auth_accounts WHEN NEW.username<>OLD.username
BEGIN
  DELETE FROM profile_username_aliases
    WHERE username=NEW.username AND profile_id=(SELECT id FROM profiles WHERE user_id=NEW.id);
  INSERT INTO profile_username_aliases(username,profile_id)
    SELECT username,id FROM profiles WHERE user_id=NEW.id AND username<>NEW.username;
  UPDATE profiles SET username=NEW.username WHERE user_id=NEW.id;
END;
