CREATE TABLE nookcare_settings (
  id INTEGER PRIMARY KEY CHECK(id=1),
  enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
  surfaces TEXT NOT NULL DEFAULT '["feed","comments","replies","quotes","edits"]' CHECK(json_valid(surfaces)),
  sensitivity TEXT NOT NULL DEFAULT 'balanced' CHECK(sensitivity IN ('low','balanced','high')),
  expressions TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(expressions)),
  revision INTEGER NOT NULL DEFAULT 0
) STRICT;
INSERT INTO nookcare_settings(id) VALUES(1);

CREATE TABLE nookcare_cases (
  id TEXT PRIMARY KEY,
  author_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  surface TEXT NOT NULL CHECK(surface IN ('feed','comments','replies','quotes','edits')),
  level INTEGER NOT NULL CHECK(level IN (2,3)),
  reasons TEXT NOT NULL CHECK(json_valid(reasons)),
  content_type TEXT NOT NULL CHECK(content_type IN ('post','comment')),
  content_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('flagged','pending','forwarded','approved','confirmed','dismissed','false_positive')),
  payload TEXT CHECK(payload IS NULL OR json_valid(payload)),
  decision_id TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) STRICT;
CREATE INDEX nookcare_queue ON nookcare_cases(status,created_at DESC,id);
CREATE INDEX nookcare_recurrence ON nookcare_cases(author_id,created_at DESC);
CREATE UNIQUE INDEX nookcare_decision ON nookcare_cases(decision_id) WHERE decision_id IS NOT NULL;

CREATE TABLE nookcare_metrics (
  day TEXT NOT NULL,
  event TEXT NOT NULL CHECK(event IN ('revised','flagged','held','false_positive')),
  total INTEGER NOT NULL CHECK(total >= 0),
  PRIMARY KEY(day,event)
) STRICT;

CREATE TRIGGER nookcare_count_case AFTER INSERT ON nookcare_cases BEGIN
  INSERT INTO nookcare_metrics VALUES(date('now'), CASE NEW.level WHEN 2 THEN 'flagged' ELSE 'held' END, 1)
  ON CONFLICT(day,event) DO UPDATE SET total=total+1;
END;

CREATE TRIGGER nookcare_count_false_positive AFTER UPDATE OF status ON nookcare_cases
WHEN OLD.status<>'false_positive' AND NEW.status='false_positive' BEGIN
  INSERT INTO nookcare_metrics VALUES(date('now'),'false_positive',1)
  ON CONFLICT(day,event) DO UPDATE SET total=total+1;
END;

CREATE VIEW d1_nookcare_staff AS
SELECT a.token_hash,a.user_id,a.is_root AS can_configure,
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
