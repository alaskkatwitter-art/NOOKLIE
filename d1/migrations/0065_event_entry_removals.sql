CREATE TABLE event_entry_removals (
  event_id TEXT NOT NULL REFERENCES story_events(id) ON DELETE CASCADE,
  story_id TEXT NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
  removed_by TEXT REFERENCES auth_accounts(id) ON DELETE SET NULL,
  reason TEXT NOT NULL CHECK(length(trim(reason)) BETWEEN 1 AND 500),
  removed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY(event_id,story_id)
) STRICT;

CREATE TRIGGER remove_disqualified_event_entry
AFTER INSERT ON event_entry_removals
BEGIN
  DELETE FROM story_event_entries WHERE event_id=NEW.event_id AND story_id=NEW.story_id;
END;
