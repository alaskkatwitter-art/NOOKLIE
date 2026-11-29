CREATE VIEW d1_moderation_reprimand_access AS
SELECT a.token_hash, a.user_id, d.id AS department_id,
       CASE
         WHEN a.is_root = 1 OR EXISTS (
           SELECT 1 FROM d1_mod_grants g
           WHERE g.token_hash = a.token_hash AND g.department_id = d.id
             AND g.code = 'moderation.reprimands.severe'
         ) THEN 5
         WHEN EXISTS (
           SELECT 1 FROM d1_mod_grants g
           WHERE g.token_hash = a.token_hash AND g.department_id = d.id
             AND g.code = 'moderation.reprimands.apply'
         ) THEN 3
         ELSE 0
       END AS max_level
FROM d1_mod_actor a
JOIN departments d ON d.slug = 'moderacao' AND d.status = 'active';
