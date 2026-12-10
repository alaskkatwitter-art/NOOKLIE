ALTER TABLE nook_posts ADD COLUMN nookread_id TEXT;
ALTER TABLE nook_posts ADD COLUMN nookread_position INTEGER CHECK(nookread_position BETWEEN 1 AND 8);
CREATE UNIQUE INDEX nook_posts_nookread_position ON nook_posts(nookread_id,nookread_position)
WHERE nookread_id IS NOT NULL;
