CREATE TABLE IF NOT EXISTS feed_subjects (
 post TEXT PRIMARY KEY REFERENCES nook_posts(id) ON DELETE CASCADE,
 subject INTEGER NOT NULL CHECK(subject BETWEEN 1 AND 10)
);
CREATE INDEX IF NOT EXISTS feed_subject_lookup ON feed_subjects(subject,post);
