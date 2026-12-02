CREATE TABLE entre_nooks_question_boxes (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  story_id TEXT REFERENCES stories(id) ON DELETE SET NULL,
  prompt TEXT NOT NULL CHECK(length(prompt) BETWEEN 1 AND 160),
  closed INTEGER NOT NULL DEFAULT 0 CHECK(closed IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) STRICT;
CREATE INDEX entre_nooks_boxes_owner ON entre_nooks_question_boxes(owner_id,created_at DESC);
CREATE INDEX entre_nooks_boxes_story ON entre_nooks_question_boxes(story_id,closed,created_at DESC);

CREATE TABLE entre_nooks_question_messages (
  id TEXT PRIMARY KEY,
  box_id TEXT NOT NULL REFERENCES entre_nooks_question_boxes(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 500),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
) STRICT;
CREATE INDEX entre_nooks_questions_inbox ON entre_nooks_question_messages(box_id,created_at DESC);
CREATE INDEX entre_nooks_questions_sender ON entre_nooks_question_messages(sender_id,created_at DESC);
