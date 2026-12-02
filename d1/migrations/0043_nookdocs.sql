CREATE TABLE nookdocs_documents (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES auth_accounts(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 160),
  body TEXT NOT NULL DEFAULT '' CHECK(length(body)<=50000),
  notes TEXT NOT NULL DEFAULT '' CHECK(length(notes)<=10000),
  word_goal INTEGER NOT NULL DEFAULT 0 CHECK(word_goal BETWEEN 0 AND 1000000),
  revision INTEGER NOT NULL DEFAULT 1,
  archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1)),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) STRICT;

CREATE INDEX nookdocs_documents_owner ON nookdocs_documents(owner_id,archived,updated_at DESC,id);

CREATE TABLE nookdocs_revisions (
  document_id TEXT NOT NULL REFERENCES nookdocs_documents(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  notes TEXT NOT NULL,
  word_goal INTEGER NOT NULL,
  saved_at TEXT NOT NULL,
  PRIMARY KEY(document_id,revision)
) STRICT;

CREATE TRIGGER nookdocs_revision_after_save AFTER UPDATE OF title,body,notes,word_goal ON nookdocs_documents
WHEN NEW.revision>OLD.revision AND (NEW.title<>OLD.title OR NEW.body<>OLD.body OR NEW.notes<>OLD.notes OR NEW.word_goal<>OLD.word_goal)
BEGIN
  INSERT INTO nookdocs_revisions(document_id,revision,title,body,notes,word_goal,saved_at)
  VALUES(OLD.id,OLD.revision,OLD.title,OLD.body,OLD.notes,OLD.word_goal,OLD.updated_at);
  DELETE FROM nookdocs_revisions WHERE document_id=OLD.id AND revision <= NEW.revision-51;
END;

CREATE TABLE nookdocs_shares (
  document_id TEXT NOT NULL REFERENCES nookdocs_documents(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES auth_accounts(id) ON DELETE CASCADE,
  permission TEXT NOT NULL CHECK(permission IN ('read','edit')),
  PRIMARY KEY(document_id,user_id)
) STRICT;
CREATE INDEX nookdocs_shares_account ON nookdocs_shares(user_id,document_id);
