-- Use the existing account IDs for Tay, Ray and Mari. Usernames can change.
INSERT INTO platform_admins (user_id)
SELECT id FROM auth_accounts
WHERE account_status='active' AND id IN (
  '5c55af8e-7e04-4673-988a-9805e3568ffe',
  'eefc06b0-b923-4d4c-aa24-2a0bc10a3a2e',
  '145959b8-4cb1-4ceb-a559-cc3401129e49'
)
ON CONFLICT (user_id) DO NOTHING;
