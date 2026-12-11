DROP VIEW d1_profiles_with_badges;

CREATE VIEW d1_profiles_with_badges AS
SELECT p.*, CASE WHEN p.user_id IN (
  'be272a49-1f7b-49ca-998f-d265029f4b34', -- Owner
  '5c55af8e-7e04-4673-988a-9805e3568ffe', -- Tay
  'eefc06b0-b923-4d4c-aa24-2a0bc10a3a2e', -- Ray
  '145959b8-4cb1-4ceb-a559-cc3401129e49', -- Mari
  '5685e19f-3d1e-4551-918d-036f7fa78aee', -- Nooklie
  'fef49e1b-a494-4bb7-af84-68ffa23bcc36'  -- Nookulture
)
  AND p.moderation_hidden_at IS NULL
  AND EXISTS (SELECT 1 FROM auth_accounts a WHERE a.id=p.user_id AND a.account_status='active')
THEN 1 ELSE 0 END AS display_verified
FROM profiles p;


-- The official events account shares event-management permissions only.
CREATE VIEW d1_event_managers AS
SELECT a.token_hash,a.user_id FROM d1_social_actors a
WHERE a.user_id='fef49e1b-a494-4bb7-af84-68ffa23bcc36'
   OR EXISTS(SELECT 1 FROM platform_admins p WHERE p.user_id=a.user_id);
