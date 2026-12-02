CREATE TABLE nookdocs_comments (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES nookdocs_documents(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES auth_accounts(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL,
  start_offset INTEGER NOT NULL CHECK(start_offset BETWEEN 0 AND 50000),
  excerpt TEXT NOT NULL CHECK(length(excerpt) BETWEEN 1 AND 500),
  body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 2000),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) STRICT;
CREATE INDEX nookdocs_comments_document ON nookdocs_comments(document_id,created_at DESC,id);

CREATE TRIGGER nookdocs_share_notification AFTER INSERT ON nookdocs_shares
WHEN coalesce((SELECT value FROM d1_runtime_flags WHERE key='suppress_notifications'),'0')='0'
BEGIN
  INSERT INTO user_notifications(id,user_id,notification_type,title,body,href)
  VALUES(lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-8'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6))),NEW.user_id,'nookdocs_share','Documento compartilhado no NookDocs',
    'Abra o documento em Compartilhados comigo.','/nookdocs?documento='||NEW.document_id);
END;
