DROP TRIGGER d1_group_capacity;
CREATE TRIGGER d1_group_capacity BEFORE INSERT ON chat_group_members
BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM chat_threads WHERE id=NEW.thread_id AND kind='group') THEN RAISE(ABORT,'Not a group') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM chat_group_members WHERE thread_id=NEW.thread_id AND profile_id=NEW.profile_id)
  AND(SELECT count(*) FROM chat_group_members WHERE thread_id=NEW.thread_id)>=30 THEN RAISE(ABORT,'Group limit is 30') END;
END;

DROP TRIGGER d1_create_chat_group;
CREATE TRIGGER d1_create_chat_group INSTEAD OF INSERT ON d1_chat_group_commands
BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM d1_social_actors WHERE token_hash=NEW.token_hash)
  OR length(trim(NEW.name)) NOT BETWEEN 1 AND 60 THEN RAISE(ABORT,'Invalid group') END;
 SELECT CASE WHEN NOT json_valid(NEW.members) OR json_type(NEW.members)<>'array' OR json_array_length(NEW.members) NOT BETWEEN 1 AND 29
  OR EXISTS(SELECT 1 FROM json_each(NEW.members) WHERE type<>'text')
  OR (SELECT count(*) FROM json_each(NEW.members))<>(SELECT count(DISTINCT value) FROM json_each(NEW.members))
  OR EXISTS(SELECT 1 FROM json_each(NEW.members) WHERE value=(SELECT profile_id FROM d1_social_actors WHERE token_hash=NEW.token_hash))
  THEN RAISE(ABORT,'Choose 2 to 30 distinct people including yourself') END;
 SELECT CASE WHEN(SELECT count(*) FROM chat_threads WHERE initiator_id=(SELECT profile_id FROM d1_social_actors WHERE token_hash=NEW.token_hash)
  AND julianday(created_at)>julianday('now','-1 hour'))>=10 THEN RAISE(ABORT,'Too many requests') END;
 SELECT CASE WHEN EXISTS(SELECT 1 FROM json_each(NEW.members) j WHERE NOT EXISTS(SELECT 1 FROM profiles p JOIN auth_accounts a ON a.id=p.user_id
  WHERE p.id=j.value AND p.moderation_hidden_at IS NULL AND a.account_status='active')) THEN RAISE(ABORT,'Profile unavailable') END;
 SELECT CASE WHEN EXISTS(SELECT 1 FROM chat_blocks b WHERE b.blocker_id IN(
  SELECT value FROM json_each(NEW.members) UNION SELECT profile_id FROM d1_social_actors WHERE token_hash=NEW.token_hash)
  AND b.blocked_id IN(SELECT value FROM json_each(NEW.members) UNION SELECT profile_id FROM d1_social_actors WHERE token_hash=NEW.token_hash))
  THEN RAISE(ABORT,'Group unavailable') END;
 INSERT INTO chat_threads(id,initiator_id,kind,name,status)
  SELECT NEW.id,profile_id,'group',trim(NEW.name),'accepted' FROM d1_social_actors WHERE token_hash=NEW.token_hash;
 INSERT INTO chat_group_members(thread_id,profile_id,status)
  SELECT NEW.id,profile_id,'accepted' FROM d1_social_actors WHERE token_hash=NEW.token_hash;
 INSERT INTO chat_group_members(thread_id,profile_id,status) SELECT NEW.id,value,'pending' FROM json_each(NEW.members);
END;
