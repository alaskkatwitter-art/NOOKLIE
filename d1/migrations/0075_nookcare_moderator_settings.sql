DROP VIEW IF EXISTS d1_nookcare_staff;

CREATE VIEW d1_nookcare_staff AS
SELECT a.token_hash,a.user_id,
  CASE WHEN a.is_root=1 OR EXISTS (
    SELECT 1 FROM d1_mod_grants g WHERE g.token_hash=a.token_hash AND g.department_id=d.id AND g.code='moderation.manage'
  ) THEN 1 ELSE 0 END AS can_configure,
  CASE WHEN a.is_root=1 OR coalesce(r.max_level,0)=5 THEN 1 ELSE 0 END AS can_escalated,
  CASE WHEN a.is_root=1 OR coalesce(r.max_level,0)>=3 OR EXISTS (
    SELECT 1 FROM d1_mod_grants g WHERE g.token_hash=a.token_hash AND g.department_id=d.id AND g.code='moderation.manage'
  ) THEN 1 ELSE 0 END AS can_decide
FROM d1_mod_actor a
JOIN departments d ON d.slug='moderacao' AND d.status='active'
LEFT JOIN d1_moderation_reprimand_access r ON r.token_hash=a.token_hash
WHERE a.is_root=1 OR coalesce(r.max_level,0)>=3 OR EXISTS (
  SELECT 1 FROM d1_mod_grants g WHERE g.token_hash=a.token_hash AND g.department_id=d.id
    AND g.code IN ('moderation.view','moderation.manage')
);
