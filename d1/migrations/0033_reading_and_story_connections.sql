DROP TRIGGER IF EXISTS d1_mural_notification;

CREATE TABLE chapter_highlights (
  id TEXT PRIMARY KEY NOT NULL,
  chapter_id TEXT NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  start_offset INTEGER NOT NULL CHECK(start_offset>=0),
  quote TEXT NOT NULL CHECK(length(quote) BETWEEN 1 AND 1000),
  UNIQUE(profile_id,chapter_id,start_offset,quote)
) STRICT;

CREATE TABLE story_coauthors (
  story_id TEXT NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  accepted INTEGER NOT NULL DEFAULT 0 CHECK(accepted IN (0,1)),
  PRIMARY KEY(story_id,profile_id)
) STRICT;
CREATE INDEX story_coauthors_profile_idx ON story_coauthors(profile_id,accepted,story_id);

CREATE TABLE story_gifts (
  story_id TEXT NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  recipient_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  message TEXT NOT NULL CHECK(length(message)<=300),
  PRIMARY KEY(story_id,sender_id,recipient_id)
) STRICT;

CREATE TRIGGER d1_story_coauthor_invitation AFTER INSERT ON story_coauthors
BEGIN
  INSERT INTO user_notifications(id,user_id,notification_type,title,body,href,actor_id)
    SELECT lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-8'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),
      recipient.user_id,'story_coauthor_invite','Convite de coautoria',s.title,'/minhas-historias',s.author_id
    FROM stories s JOIN profiles recipient ON recipient.id=NEW.profile_id WHERE s.id=NEW.story_id;
END;

CREATE TRIGGER d1_story_gift_notification AFTER INSERT ON story_gifts
BEGIN
  INSERT INTO user_notifications(id,user_id,notification_type,title,body,href,actor_id)
    SELECT lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-8'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),
      recipient.user_id,'story_gift','Você recebeu uma fanfic de presente',
      '@'||sender.username||' enviou “'||s.title||'”'||CASE WHEN NEW.message='' THEN '.' ELSE '. '||NEW.message END,
      '/historia/'||s.id,NEW.sender_id
    FROM stories s JOIN profiles recipient ON recipient.id=NEW.recipient_id JOIN profiles sender ON sender.id=NEW.sender_id
    WHERE s.id=NEW.story_id;
END;
