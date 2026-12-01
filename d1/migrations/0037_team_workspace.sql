CREATE TABLE IF NOT EXISTS team_work_items (
  id TEXT PRIMARY KEY,
  department_id TEXT NOT NULL REFERENCES departments(id),
  author_id TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK(status IN ('draft','review','approved','published','todo','doing','done')),
  review_note TEXT NOT NULL DEFAULT '',
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  published_at TEXT
);
CREATE INDEX IF NOT EXISTS team_work_by_department ON team_work_items(department_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS team_work_published ON team_work_items(published_at DESC) WHERE status='published';

INSERT OR IGNORE INTO permissions(code, name, description, scope) VALUES
  ('news.review', 'Revisar matérias', 'Editar matérias em revisão e aprovar ou pedir ajustes.', 'department'),
  ('news.publish', 'Publicar matérias', 'Publicar matérias aprovadas no Jornal Nooklie.', 'department');

INSERT OR IGNORE INTO team_role_permissions(role_id, permission_code)
SELECT r.id, p.code FROM team_roles r
JOIN departments d ON d.id=r.department_id AND d.slug='jornal-nooklie'
JOIN permissions p ON p.code IN ('news.review','news.publish')
WHERE lower(trim(r.name)) IN ('editor-chefe', 'editora-chefe', 'editor chefe', 'editora chefe', 'editor(a)-chefe', 'editor(a) chefe')
   OR (p.code='news.review' AND lower(trim(r.name)) IN ('editor', 'editora', 'editor(a)'));
