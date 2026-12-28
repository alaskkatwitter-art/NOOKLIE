CREATE TABLE IF NOT EXISTS nookme_books (
 owner TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
 id TEXT NOT NULL, summary TEXT NOT NULL, payload TEXT NOT NULL,
 rev INTEGER NOT NULL, changed INTEGER NOT NULL, PRIMARY KEY(owner,id)
);
CREATE INDEX IF NOT EXISTS nookme_shelf ON nookme_books(owner,changed DESC);
