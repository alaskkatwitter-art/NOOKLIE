CREATE VIEW d1_community_triage_staff AS
SELECT DISTINCT a.token_hash,a.user_id
FROM d1_social_actors a
JOIN team_memberships m ON m.user_id=a.user_id AND m.status='active'
JOIN team_roles r ON r.id=m.role_id AND r.department_id=m.department_id AND r.status='active'
JOIN departments d ON d.id=m.department_id AND d.slug='moderacao' AND d.status='active'
WHERE r.name IN ('Moderador','Secretário da Comunidade');

CREATE TABLE moderation_watchlist (
  profile_id TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  registered_by TEXT NOT NULL REFERENCES auth_accounts(id),
  reason TEXT NOT NULL CHECK(length(trim(reason)) BETWEEN 10 AND 1000),
  registered_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) STRICT;

CREATE TABLE moderation_suggestion_votes (
  ticket_id TEXT NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  voter_id TEXT NOT NULL REFERENCES auth_accounts(id) ON DELETE CASCADE,
  useful INTEGER NOT NULL CHECK(useful IN (0,1)),
  PRIMARY KEY(ticket_id,voter_id)
) STRICT;
