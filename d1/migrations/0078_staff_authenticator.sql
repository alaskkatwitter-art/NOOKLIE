CREATE TABLE auth_staff_totp (
  user_id TEXT PRIMARY KEY REFERENCES auth_accounts(id) ON DELETE CASCADE,
  enrollment_id TEXT NOT NULL,
  secret_cipher TEXT NOT NULL,
  setup_expires_at INTEGER NOT NULL,
  enabled_at INTEGER,
  last_counter INTEGER NOT NULL DEFAULT -1
);

ALTER TABLE auth_sessions ADD COLUMN mfa_enrollment_id TEXT;
ALTER TABLE auth_sessions ADD COLUMN mfa_counter INTEGER;

CREATE TRIGGER auth_staff_totp_session
BEFORE INSERT ON auth_sessions
WHEN EXISTS (SELECT 1 FROM auth_staff_totp WHERE user_id=NEW.user_id AND enabled_at IS NOT NULL)
BEGIN
  UPDATE auth_staff_totp SET last_counter=NEW.mfa_counter
  WHERE user_id=NEW.user_id AND enrollment_id=NEW.mfa_enrollment_id AND enabled_at IS NOT NULL
    AND NEW.mfa_counter > last_counter;
  SELECT CASE WHEN changes() <> 1 THEN RAISE(ABORT, 'Authenticator code required or already used') END;
END;

CREATE TRIGGER auth_staff_totp_revoke
AFTER UPDATE OF enabled_at ON auth_staff_totp
WHEN OLD.enabled_at IS NULL AND NEW.enabled_at IS NOT NULL
BEGIN
  DELETE FROM auth_sessions WHERE user_id=NEW.user_id;
END;

CREATE TRIGGER auth_staff_totp_recovery
AFTER UPDATE OF recovery_key_hash ON auth_accounts
WHEN NEW.recovery_key_hash <> OLD.recovery_key_hash
BEGIN
  DELETE FROM auth_staff_totp WHERE user_id=NEW.id;
END;
