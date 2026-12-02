CREATE TABLE writing_clubs (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 60),
  description TEXT NOT NULL DEFAULT '' CHECK(length(description)<=500),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) STRICT;

CREATE TABLE writing_club_members (
  club_id TEXT NOT NULL REFERENCES writing_clubs(id) ON DELETE CASCADE,
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK(status IN ('invited','active')),
  pinned INTEGER NOT NULL DEFAULT 0 CHECK(pinned IN (0,1)),
  PRIMARY KEY(club_id,profile_id)
) STRICT;

CREATE INDEX writing_club_members_profile ON writing_club_members(profile_id,status,pinned);
CREATE TRIGGER writing_club_owner_added AFTER INSERT ON writing_clubs
BEGIN
  INSERT INTO writing_club_members(club_id,profile_id,status) VALUES(NEW.id,NEW.owner_id,'active');
END;
