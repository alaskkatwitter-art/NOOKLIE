ALTER TABLE nook_posts ADD COLUMN design_credit TEXT CHECK(length(design_credit)<=120);
