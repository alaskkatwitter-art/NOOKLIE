ALTER TABLE moderation_reprimands ADD COLUMN appeal_until TEXT;
ALTER TABLE moderation_reprimands ADD COLUMN delete_at TEXT;

CREATE INDEX moderation_permanent_ban_deletion ON moderation_reprimands(delete_at, target_user_id)
WHERE status='applied' AND level=5 AND revoked_at IS NULL AND delete_at IS NOT NULL;

-- Start deadlines only for a newly applied decision. Existing bans require review
-- before they can start an irreversible account-deletion deadline.
CREATE TRIGGER moderation_permanent_ban_deadlines
AFTER UPDATE OF status ON moderation_reprimands
WHEN OLD.status<>'applied' AND NEW.status='applied' AND NEW.level=5
BEGIN
  UPDATE moderation_reprimands
  SET appeal_until=strftime('%Y-%m-%dT%H:%M:%fZ', NEW.applied_at, '+24 hours'),
      delete_at=strftime('%Y-%m-%dT%H:%M:%fZ', NEW.applied_at, '+48 hours')
  WHERE id=NEW.id;
END;

CREATE TRIGGER moderation_permanent_ban_email_only
BEFORE INSERT ON moderation_reprimand_appeals
WHEN EXISTS (SELECT 1 FROM moderation_reprimands WHERE id=NEW.case_id AND level=5 AND appeal_until IS NOT NULL)
BEGIN
  SELECT RAISE(ABORT, 'Permanent ban appeal requires email');
END;

CREATE TRIGGER moderation_permanent_ban_password_recovery
BEFORE UPDATE OF password_hash, recovery_key_hash ON auth_accounts
WHEN NEW.deleted_at IS NULL AND NEW.recovery_key_hash IS NOT OLD.recovery_key_hash
  AND EXISTS (SELECT 1 FROM moderation_reprimands WHERE target_user_id=NEW.id
    AND status='applied' AND level=5 AND appeal_until IS NOT NULL AND revoked_at IS NULL)
BEGIN
  SELECT RAISE(ABORT, 'Account restricted by moderation');
END;
