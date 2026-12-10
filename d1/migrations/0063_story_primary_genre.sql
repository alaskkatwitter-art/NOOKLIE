-- NULL keeps the tag-based fallback for existing works. An empty string means
-- the author explicitly cleared the primary genre.
ALTER TABLE stories ADD COLUMN primary_genre TEXT CHECK(length(primary_genre)<=80);
