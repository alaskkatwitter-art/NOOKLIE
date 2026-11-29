INSERT INTO permissions (code, name, description) VALUES
  ('moderation.reprimands.apply', 'Aplicar repreensões de níveis 1 a 3',
   'Acessar o histórico de repreensões e aplicar medidas de nível 1 a 3.'),
  ('moderation.reprimands.severe', 'Aplicar repreensões de níveis 4 e 5',
   'Acessar o histórico de repreensões e aplicar medidas de nível 4 e 5.')
ON CONFLICT(code) DO NOTHING;

INSERT INTO team_role_permissions (role_id, permission_code)
SELECT r.id, p.code
FROM team_roles r
JOIN departments d ON d.id = r.department_id
CROSS JOIN permissions p
WHERE d.slug = 'moderacao'
  AND (
    (r.name IN ('Secretário da Comunidade', 'Moderador') AND p.code = 'moderation.reprimands.apply')
    OR (r.name = 'Moderador' AND p.code = 'moderation.reprimands.severe')
  )
ON CONFLICT(role_id, permission_code) DO NOTHING;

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
