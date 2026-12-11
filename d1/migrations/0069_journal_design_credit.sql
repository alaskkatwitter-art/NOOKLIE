ALTER TABLE team_work_items ADD COLUMN design_credit TEXT CHECK(length(design_credit)<=120);
