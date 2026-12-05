-- Reserve public verification for the five designated accounts. Match immutable
-- account IDs so renames and reassignments of a username cannot transfer it.
DROP VIEW d1_profiles_with_badges;

CREATE VIEW d1_profiles_with_badges AS
SELECT p.*, CASE WHEN p.user_id IN (
  'be272a49-1f7b-49ca-998f-d265029f4b34', -- Owner
  '5c55af8e-7e04-4673-988a-9805e3568ffe', -- Tay
  'eefc06b0-b923-4d4c-aa24-2a0bc10a3a2e', -- Ray
  '145959b8-4cb1-4ceb-a559-cc3401129e49', -- Mari
  '5685e19f-3d1e-4551-918d-036f7fa78aee'  -- Nooklie
)
  AND p.moderation_hidden_at IS NULL
  AND EXISTS (SELECT 1 FROM auth_accounts a WHERE a.id=p.user_id AND a.account_status='active')
THEN 1 ELSE 0 END AS display_verified
FROM profiles p;
