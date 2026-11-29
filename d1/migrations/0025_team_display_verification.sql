-- The public badge follows active staff roles without changing independent
-- verification, account identity, or any permission.
CREATE VIEW d1_profiles_with_badges AS
SELECT p.*, CASE WHEN p.verified=1 OR (
  p.moderation_hidden_at IS NULL
  AND EXISTS (SELECT 1 FROM auth_accounts a WHERE a.id=p.user_id AND a.account_status='active')
  AND (
    EXISTS (SELECT 1 FROM platform_admins a WHERE a.user_id=p.user_id)
    OR EXISTS (
      SELECT 1 FROM team_memberships m
      JOIN team_roles r ON r.id=m.role_id AND r.department_id=m.department_id AND r.status='active'
      JOIN departments d ON d.id=m.department_id AND d.status='active'
      WHERE m.user_id=p.user_id AND m.status='active'
    )
  )
) THEN 1 ELSE 0 END AS display_verified
FROM profiles p;
