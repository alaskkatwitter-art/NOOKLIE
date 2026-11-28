-- Private data: deliberately separate from public story metadata and exports.
CREATE TABLE IF NOT EXISTS story_planning (
 story_id TEXT PRIMARY KEY REFERENCES stories(id) ON DELETE CASCADE,
 content TEXT NOT NULL,
 updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
