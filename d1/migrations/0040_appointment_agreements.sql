CREATE TABLE application_agreements (
  application_id TEXT PRIMARY KEY REFERENCES applications(id) ON DELETE CASCADE,
  role_id TEXT NOT NULL REFERENCES team_roles(id),
  offered_by TEXT REFERENCES auth_accounts(id) ON DELETE SET NULL,
  document TEXT NOT NULL CHECK(json_valid(document) AND json_type(document)='object'),
  offered_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  accepted_at TEXT,
  declined_at TEXT,
  signed_username TEXT,
  allow_announcement INTEGER NOT NULL DEFAULT 0 CHECK (allow_announcement IN (0,1)),
  CHECK (accepted_at IS NULL OR declined_at IS NULL),
  CHECK ((accepted_at IS NULL) = (signed_username IS NULL)),
  CHECK (accepted_at IS NOT NULL OR allow_announcement=0)
) STRICT;

-- Keep the link on drafts even if the original application is deleted, so
-- publication still requires an eligible appointment.
ALTER TABLE team_work_items ADD COLUMN announcement_application_id TEXT;

CREATE VIEW d1_public_appointment_announcements AS
SELECT x.id AS application_id,p.username,json_extract(g.document,'$.role') AS role,
  json_extract(g.document,'$.department') AS department
FROM application_agreements g JOIN applications x ON x.id=g.application_id
JOIN auth_accounts u ON u.id=x.user_id AND u.account_status='active'
JOIN profiles p ON p.user_id=u.id AND p.is_private=0 AND p.moderation_hidden_at IS NULL
JOIN team_roles r ON r.id=g.role_id AND r.status='active'
JOIN departments d ON d.id=r.department_id AND d.status='active'
WHERE g.accepted_at IS NOT NULL AND g.allow_announcement=1
  AND EXISTS(SELECT 1 FROM team_memberships m WHERE m.user_id=x.user_id AND m.role_id=r.id
    AND m.department_id=d.id AND m.status='active');

CREATE UNIQUE INDEX team_work_appointment_announcement_idx ON team_work_items(announcement_application_id)
WHERE announcement_application_id IS NOT NULL;
