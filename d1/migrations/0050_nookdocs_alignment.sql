ALTER TABLE nookdocs_documents ADD COLUMN alignment TEXT NOT NULL DEFAULT 'left' CHECK(alignment IN ('left', 'justify'));
ALTER TABLE nookdocs_revisions ADD COLUMN alignment TEXT NOT NULL DEFAULT 'left' CHECK(alignment IN ('left', 'justify'));

DROP TRIGGER nookdocs_revision_after_save;
CREATE TRIGGER nookdocs_revision_after_save AFTER UPDATE OF title,body,notes,word_goal,alignment ON nookdocs_documents
WHEN NEW.revision>OLD.revision AND (
  NEW.title<>OLD.title OR NEW.body<>OLD.body OR NEW.notes<>OLD.notes OR
  NEW.word_goal<>OLD.word_goal OR NEW.alignment<>OLD.alignment
)
BEGIN
  INSERT INTO nookdocs_revisions(document_id,revision,title,body,notes,word_goal,alignment,saved_at)
  VALUES(OLD.id,OLD.revision,OLD.title,OLD.body,OLD.notes,OLD.word_goal,OLD.alignment,OLD.updated_at);
  DELETE FROM nookdocs_revisions WHERE document_id=OLD.id AND revision <= NEW.revision-51;
END;
