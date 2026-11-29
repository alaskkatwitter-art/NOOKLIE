-- Run after loading the moderation department and team roles into D1.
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
