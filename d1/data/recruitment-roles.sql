INSERT INTO departments(id,name,slug,description,sort_order)
VALUES ('d25a22d0-6651-4700-a113-c2f12d70d307','Políticas e Regras','politicas-e-regras',
  'Redação e revisão de regras internas do Nooklie.', 80)
ON CONFLICT(slug) DO NOTHING;

INSERT INTO team_roles(id,department_id,name,description,badge_title,badge_description)
SELECT '59898e92-cba8-4fb4-a066-a0569390fd20',id,'Editor Legislativo',
  'Redigir e revisar regras da comunidade e procedimentos internos em linguagem clara, com noções de direito digital e privacidade. Registrar mudanças, propor exemplos e encaminhar dúvidas jurídicas à administração. Submeter propostas à aprovação da administração antes de publicá-las.',
  'Editor Legislativo','Políticas e Regras do Nooklie'
FROM departments WHERE slug='politicas-e-regras'
ON CONFLICT(department_id,name) DO NOTHING;

-- Restore the appointment choices for departments whose vacancies were opened first.
-- Existing roles, memberships and permission grants are preserved.
WITH catalog(id,slug,name,description) AS (VALUES
  ('f008236d-b251-4511-9cd4-3d083cd76efc','jornal-nooklie','Jornalista do Nooklie',
    'Propor e apurar pautas, entrevistar integrantes da comunidade e escrever matérias e colunas. Encaminhar os textos e as fontes para revisão editorial antes da publicação.'),
  ('48bd27ba-31c4-43a9-baaf-82c004454091','equipe-editorial','Integrante da Equipe Editorial',
    'Selecionar obras para recomendações e destaques, revisar textos institucionais e preparar guias de apoio aos autores. Respeitar autoria e solicitar autorização para mudanças em obras de terceiros.'),
  ('a8ed9a1b-fff5-4090-8319-dd20b9437012','eventos','Integrante da Equipe de Eventos',
    'Planejar desafios, mostras e outras atividades literárias, preparar cronogramas e regras, orientar participantes e acompanhar a execução dos eventos.'),
  ('e4eddf44-7884-45a9-84ca-bc19dc6cc155','design','Designer do Nooklie',
    'Criar banners, capas de destaque, modelos para o Jornal, peças de eventos e artes para as redes sociais. Zelar pela identidade visual e registrar créditos e autorizações.'),
  ('79f34141-a0c0-407d-b621-241ebbe4392f','comunidade','Integrante da Equipe de Comunidade',
    'Receber novos usuários, promover conversas e enquetes e encaminhar dúvidas e sugestões. Remeter conflitos e denúncias à Moderação pelos canais internos.'),
  ('7e42d82c-8e1f-47ad-a446-1a66098f99de','clube-de-leitura','Integrante do Clube de Leitura',
    'Organizar curadoria e votações, planejar a leitura coletiva e mediar conversas sobre as obras selecionadas. Acompanhar a participação ao longo do ciclo de leitura.'),
  ('39912839-3656-4636-a123-d1489bc28ef2','coordenador-de-redes-sociais','Coordenador de Mídias Sociais',
    'Planejar pautas e preparar posts, peças simples e vídeos curtos para as redes oficiais. Divulgar histórias com autorização e encaminhar dúvidas da comunidade pelos canais da equipe.')
)
INSERT INTO team_roles(id,department_id,name,description,badge_title,badge_description)
SELECT c.id,d.id,c.name,c.description,c.name,d.name
FROM catalog c JOIN departments d ON d.slug=c.slug AND d.status='active'
WHERE NOT EXISTS (SELECT 1 FROM team_roles r WHERE r.department_id=d.id AND r.status='active')
ON CONFLICT(department_id,name) DO NOTHING;
