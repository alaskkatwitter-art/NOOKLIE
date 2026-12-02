DROP VIEW d1_community_triage_staff;
CREATE VIEW d1_community_triage_staff AS
SELECT a.token_hash,a.user_id
FROM d1_social_actors a
JOIN team_memberships m ON m.user_id=a.user_id AND m.status='active'
JOIN team_roles r ON r.id=m.role_id AND r.department_id=m.department_id AND r.status='active'
JOIN departments d ON d.id=m.department_id AND d.slug='moderacao' AND d.status='active'
WHERE r.name IN ('Moderador','Secretário da Comunidade')
UNION
SELECT a.token_hash,a.user_id
FROM d1_mod_actor a
WHERE a.is_root=1 AND a.user_id='be272a49-1f7b-49ca-998f-d265029f4b34';
