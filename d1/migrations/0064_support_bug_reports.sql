ALTER TABLE support_tickets ADD COLUMN is_bug_report INTEGER NOT NULL DEFAULT 0
  CHECK(is_bug_report IN (0,1) AND (is_bug_report=0 OR category='help'));
