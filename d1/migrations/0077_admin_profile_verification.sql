ALTER TABLE profiles ADD COLUMN official_team_profile INTEGER NOT NULL DEFAULT 0
  CHECK (official_team_profile IN (0, 1));

ALTER TABLE profiles ADD COLUMN public_verification INTEGER NOT NULL DEFAULT 0
  CHECK (public_verification IN (0, 1));

UPDATE profiles SET official_team_profile = 1
WHERE id = 'fef49e1b-a494-4bb7-af84-68ffa23bcc36';

UPDATE profiles SET public_verification = 1 WHERE user_id IN (
  'be272a49-1f7b-49ca-998f-d265029f4b34', -- Owner
  '5c55af8e-7e04-4673-988a-9805e3568ffe', -- Tay
  'eefc06b0-b923-4d4c-aa24-2a0bc10a3a2e', -- Ray
  '145959b8-4cb1-4ceb-a559-cc3401129e49', -- Mari
  '5685e19f-3d1e-4551-918d-036f7fa78aee', -- Nooklie
  'fef49e1b-a494-4bb7-af84-68ffa23bcc36', -- Nookulture
  '671e7229-e92a-4a43-ac85-22ab0c8950bf'  -- Nookhelp
);

DROP VIEW d1_profiles_with_badges;

CREATE VIEW d1_profiles_with_badges AS
SELECT p.*, CASE WHEN p.public_verification = 1
  AND p.moderation_hidden_at IS NULL
  AND EXISTS (SELECT 1 FROM auth_accounts a WHERE a.id = p.user_id AND a.account_status = 'active')
THEN 1 ELSE 0 END AS display_verified
FROM profiles p;
