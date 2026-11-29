CREATE TABLE moderation_reprimands (
  id TEXT PRIMARY KEY NOT NULL,
  target_user_id TEXT NOT NULL REFERENCES auth_accounts(id),
  created_by TEXT NOT NULL REFERENCES auth_accounts(id),
  rule TEXT NOT NULL CHECK (rule IN ('respect','privacy','copyright','classification','collaboration','moderation','ai','training')),
  reason TEXT NOT NULL CHECK (length(trim(reason)) BETWEEN 10 AND 2000),
  evidence_links TEXT NOT NULL DEFAULT '[]' CHECK (json_type(evidence_links) = 'array' AND json_array_length(evidence_links) <= 5),
  evidence_files TEXT NOT NULL DEFAULT '[]' CHECK (json_type(evidence_files) = 'array' AND json_array_length(evidence_files) <= 3),
  status TEXT NOT NULL CHECK (status IN ('pending','forwarded','applied','dismissed')),
  level INTEGER CHECK (level BETWEEN 1 AND 5),
  applied_by TEXT REFERENCES auth_accounts(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  applied_at TEXT,
  expires_at TEXT,
  revoked_at TEXT,
  CHECK ((status = 'applied') = (level IS NOT NULL AND applied_by IS NOT NULL AND applied_at IS NOT NULL)),
  CHECK ((coalesce(level,0) IN (3,4)) = (expires_at IS NOT NULL))
) STRICT;

CREATE INDEX moderation_reprimands_history ON moderation_reprimands(target_user_id, created_at DESC, id);
CREATE INDEX moderation_reprimands_restrictions ON moderation_reprimands(target_user_id, level, expires_at)
  WHERE status = 'applied' AND revoked_at IS NULL AND level >= 3;
CREATE INDEX moderation_reprimands_queue ON moderation_reprimands(status, created_at DESC);

CREATE TABLE moderation_reprimand_appeals (
  case_id TEXT PRIMARY KEY NOT NULL REFERENCES moderation_reprimands(id),
  reason TEXT NOT NULL CHECK (length(trim(reason)) BETWEEN 10 AND 2000),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','upheld','revoked')),
  decision_reason TEXT,
  reviewed_by TEXT REFERENCES auth_accounts(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  reviewed_at TEXT
) STRICT;
CREATE INDEX moderation_reprimand_appeals_pending ON moderation_reprimand_appeals(status);

CREATE VIEW d1_active_reprimand_restrictions AS
SELECT id, target_user_id, level, expires_at
FROM moderation_reprimands
WHERE status='applied' AND revoked_at IS NULL AND level>=3
  AND (expires_at IS NULL OR julianday(expires_at)>julianday('now'));

-- The recorded restriction remains independent of manual administrative suspensions.
CREATE TRIGGER reprimand_prevent_session_insert BEFORE INSERT ON auth_sessions
WHEN EXISTS (SELECT 1 FROM d1_active_reprimand_restrictions WHERE target_user_id=NEW.user_id AND level>=4)
BEGIN SELECT RAISE(ABORT,'Account restricted by moderation'); END;

CREATE TRIGGER reprimand_prevent_session_update BEFORE UPDATE OF user_id ON auth_sessions
WHEN EXISTS (SELECT 1 FROM d1_active_reprimand_restrictions WHERE target_user_id=NEW.user_id AND level>=4)
BEGIN SELECT RAISE(ABORT,'Account restricted by moderation'); END;

CREATE VIEW d1_reprimand_commands AS
SELECT CAST(NULL AS TEXT) AS id, CAST(NULL AS TEXT) AS token_hash, CAST(NULL AS TEXT) AS operation,
       CAST(NULL AS TEXT) AS case_id, CAST(NULL AS TEXT) AS data WHERE 0;

CREATE TRIGGER reprimand_open INSTEAD OF INSERT ON d1_reprimand_commands
WHEN NEW.operation IN ('open','forward')
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM d1_moderation_reprimand_access a WHERE a.token_hash=NEW.token_hash AND a.max_level>=3
  ) THEN RAISE(ABORT,'Reprimand permission required') END;
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM auth_accounts t JOIN d1_mod_actor a ON a.token_hash=NEW.token_hash
    WHERE t.id=json_extract(NEW.data,'$.target') AND t.id<>a.user_id
      AND NOT EXISTS (SELECT 1 FROM platform_admins p WHERE p.user_id=t.id)
  ) THEN RAISE(ABORT,'Protected or unavailable account') END;
  INSERT INTO moderation_reprimands(id,target_user_id,created_by,rule,reason,evidence_links,evidence_files,status)
  SELECT NEW.case_id,json_extract(NEW.data,'$.target'),user_id,json_extract(NEW.data,'$.rule'),
    trim(json_extract(NEW.data,'$.reason')),json_extract(NEW.data,'$.links'),json_extract(NEW.data,'$.files'),
    CASE NEW.operation WHEN 'forward' THEN 'forwarded' ELSE 'pending' END
  FROM d1_mod_actor WHERE token_hash=NEW.token_hash;
  INSERT INTO admin_audit_log(id,actor_user_id,action,subject_type,subject_id,details)
  SELECT NEW.id,created_by,'moderation.reprimand.'||NEW.operation,'moderation_reprimand',id,
         json_object('target_user_id',target_user_id,'rule',rule)
  FROM moderation_reprimands WHERE id=NEW.case_id;
END;

CREATE TRIGGER reprimand_review INSTEAD OF INSERT ON d1_reprimand_commands
WHEN NEW.operation IN ('apply','dismiss','escalate')
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM d1_moderation_reprimand_access a JOIN moderation_reprimands c ON c.id=NEW.case_id
    WHERE a.token_hash=NEW.token_hash AND a.max_level>=3
      AND (c.status='pending' OR a.max_level=5)
      AND (NEW.operation<>'apply' OR coalesce(a.max_level>=json_extract(NEW.data,'$.level'),0))
  ) THEN RAISE(ABORT,'Reprimand permission required') END;
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM moderation_reprimands c JOIN d1_mod_actor a ON a.token_hash=NEW.token_hash
    WHERE c.id=NEW.case_id AND c.status IN ('pending','forwarded')
      AND c.target_user_id<>a.user_id
      AND NOT EXISTS (SELECT 1 FROM platform_admins p WHERE p.user_id=c.target_user_id)
      AND (NEW.operation<>'escalate' OR c.status='pending')
  ) THEN RAISE(ABORT,'Reprimand case unavailable') END;
  SELECT CASE WHEN NEW.operation='apply' AND NOT coalesce((
    json_type(NEW.data,'$.level')='integer' AND json_extract(NEW.data,'$.level') BETWEEN 1 AND 5
    AND (json_extract(NEW.data,'$.level')<>4 OR
      (json_type(NEW.data,'$.days')='integer' AND json_extract(NEW.data,'$.days') IN (3,7,15,30)))
  ),0) THEN RAISE(ABORT,'Invalid reprimand level or duration') END;
  UPDATE moderation_reprimands
  SET status=CASE NEW.operation WHEN 'apply' THEN 'applied' WHEN 'dismiss' THEN 'dismissed' ELSE 'forwarded' END,
      level=CASE WHEN NEW.operation='apply' THEN json_extract(NEW.data,'$.level') END,
      applied_by=CASE WHEN NEW.operation='apply' THEN (SELECT user_id FROM d1_mod_actor WHERE token_hash=NEW.token_hash) END,
      applied_at=CASE WHEN NEW.operation='apply' THEN strftime('%Y-%m-%dT%H:%M:%fZ','now') END,
      expires_at=CASE WHEN NEW.operation='apply' THEN CASE json_extract(NEW.data,'$.level')
        WHEN 3 THEN strftime('%Y-%m-%dT%H:%M:%fZ','now','+24 hours')
        WHEN 4 THEN strftime('%Y-%m-%dT%H:%M:%fZ','now','+'||json_extract(NEW.data,'$.days')||' days')
      END END
  WHERE id=NEW.case_id;
  INSERT INTO admin_audit_log(id,actor_user_id,action,subject_type,subject_id,details)
  SELECT NEW.id,(SELECT user_id FROM d1_mod_actor WHERE token_hash=NEW.token_hash),
         'moderation.reprimand.'||NEW.operation,'moderation_reprimand',id,
         json_object('target_user_id',target_user_id,'level',level,'expires_at',expires_at)
  FROM moderation_reprimands WHERE id=NEW.case_id;
  INSERT INTO user_notifications(id,user_id,notification_type,title,body,href)
  SELECT NEW.id,target_user_id,'moderation_reprimand',
    CASE level WHEN 1 THEN 'Orientação formal' WHEN 2 THEN 'Advertência oficial' WHEN 3 THEN 'Strike disciplinar'
      WHEN 4 THEN 'Suspensão temporária' ELSE 'Banimento permanente' END,
    CASE rule
      WHEN 'respect' THEN 'Respeito entre leitores e escritores'
      WHEN 'privacy' THEN 'Conta e privacidade'
      WHEN 'copyright' THEN 'Direitos autorais e traduções'
      WHEN 'classification' THEN 'Classificação, avisos e conteúdo proibido'
      WHEN 'collaboration' THEN 'Colaboração, autoria e créditos'
      WHEN 'moderation' THEN 'Denúncias, reincidência e evasão de medidas'
      WHEN 'ai' THEN 'Identificação e uso de inteligência artificial'
      ELSE 'Proteção de obras contra treinamento de IA'
    END || char(10) || reason,'/minhas-repreensoes'
  FROM moderation_reprimands WHERE id=NEW.case_id AND NEW.operation='apply'
    AND coalesce((SELECT value FROM d1_runtime_flags WHERE key='suppress_notifications'),'0')='0';
  DELETE FROM auth_sessions WHERE user_id IN (
    SELECT target_user_id FROM moderation_reprimands WHERE id=NEW.case_id AND NEW.operation='apply' AND level>=4
  );
END;

CREATE TRIGGER reprimand_decide INSTEAD OF INSERT ON d1_reprimand_commands
WHEN NEW.operation IN ('uphold','revoke')
BEGIN
  SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM d1_mod_actor WHERE token_hash=NEW.token_hash AND is_root=1)
    THEN RAISE(ABORT,'Reprimand permission required') END;
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM moderation_reprimands c WHERE c.id=NEW.case_id AND c.status='applied' AND c.revoked_at IS NULL
      AND (NEW.operation='revoke' OR EXISTS (
        SELECT 1 FROM moderation_reprimand_appeals v WHERE v.case_id=c.id AND v.status='pending'
      ))
  ) THEN RAISE(ABORT,'Reprimand case unavailable') END;
  SELECT CASE WHEN NOT coalesce(length(trim(json_extract(NEW.data,'$.reason'))) BETWEEN 10 AND 2000,0)
    THEN RAISE(ABORT,'Invalid reprimand decision') END;
  UPDATE moderation_reprimands SET revoked_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
  WHERE id=NEW.case_id AND NEW.operation='revoke';
  UPDATE moderation_reprimand_appeals
  SET status=CASE NEW.operation WHEN 'revoke' THEN 'revoked' ELSE 'upheld' END,
      decision_reason=trim(json_extract(NEW.data,'$.reason')),
      reviewed_by=(SELECT user_id FROM d1_mod_actor WHERE token_hash=NEW.token_hash),
      reviewed_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
  WHERE case_id=NEW.case_id AND (status='pending' OR NEW.operation='revoke');
  INSERT INTO admin_audit_log(id,actor_user_id,action,subject_type,subject_id,details)
  VALUES(NEW.id,(SELECT user_id FROM d1_mod_actor WHERE token_hash=NEW.token_hash),
    'moderation.reprimand.'||NEW.operation,'moderation_reprimand',NEW.case_id,
    json_object('reason',trim(json_extract(NEW.data,'$.reason'))));
  INSERT INTO user_notifications(id,user_id,notification_type,title,body,href)
  SELECT NEW.id,target_user_id,'moderation_reprimand',
    CASE NEW.operation WHEN 'revoke' THEN 'Repreensão revogada' ELSE 'Recurso analisado' END,
    trim(json_extract(NEW.data,'$.reason')),'/minhas-repreensoes'
  FROM moderation_reprimands WHERE id=NEW.case_id
    AND coalesce((SELECT value FROM d1_runtime_flags WHERE key='suppress_notifications'),'0')='0';
END;

CREATE TRIGGER reprimand_guard_nook_posts BEFORE INSERT ON nook_posts
WHEN EXISTS (
  SELECT 1 FROM d1_active_reprimand_restrictions r JOIN profiles p ON p.user_id=r.target_user_id
  WHERE p.id=NEW.user_id
)
BEGIN SELECT RAISE(ABORT,'Interaction restricted by moderation'); END;

CREATE TRIGGER reprimand_guard_nook_comments BEFORE INSERT ON nook_comments
WHEN EXISTS (
  SELECT 1 FROM d1_active_reprimand_restrictions r JOIN profiles p ON p.user_id=r.target_user_id
  WHERE p.id=NEW.author_id
)
BEGIN SELECT RAISE(ABORT,'Interaction restricted by moderation'); END;

CREATE TRIGGER reprimand_guard_nook_reposts BEFORE INSERT ON nook_reposts
WHEN EXISTS (
  SELECT 1 FROM d1_active_reprimand_restrictions r JOIN profiles p ON p.user_id=r.target_user_id
  WHERE p.id=NEW.user_id
)
BEGIN SELECT RAISE(ABORT,'Interaction restricted by moderation'); END;

CREATE TRIGGER reprimand_guard_comments BEFORE INSERT ON comments
WHEN EXISTS (
  SELECT 1 FROM d1_active_reprimand_restrictions r JOIN profiles p ON p.user_id=r.target_user_id
  WHERE p.id=NEW.user_id
)
BEGIN SELECT RAISE(ABORT,'Interaction restricted by moderation'); END;

CREATE TRIGGER reprimand_guard_news_comments BEFORE INSERT ON news_comments
WHEN EXISTS (
  SELECT 1 FROM d1_active_reprimand_restrictions r JOIN profiles p ON p.user_id=r.target_user_id
  WHERE p.id=NEW.author_id
)
BEGIN SELECT RAISE(ABORT,'Interaction restricted by moderation'); END;

CREATE TRIGGER reprimand_guard_chat_messages BEFORE INSERT ON chat_messages
WHEN EXISTS (
  SELECT 1 FROM d1_active_reprimand_restrictions r JOIN profiles p ON p.user_id=r.target_user_id
  WHERE p.id=NEW.sender_id
)
BEGIN SELECT RAISE(ABORT,'Interaction restricted by moderation'); END;

CREATE TRIGGER reprimand_audit_appeal AFTER INSERT ON moderation_reprimand_appeals
BEGIN
  INSERT INTO admin_audit_log(id,actor_user_id,action,subject_type,subject_id,details)
  SELECT 'reprimand-appeal:'||NEW.case_id,target_user_id,'moderation.reprimand.appeal',
         'moderation_reprimand',id,'{}'
  FROM moderation_reprimands WHERE id=NEW.case_id;
END;
