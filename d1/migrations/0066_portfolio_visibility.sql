ALTER TABLE service_profiles ADD COLUMN portfolio_hidden INTEGER NOT NULL DEFAULT 0
  CHECK(portfolio_hidden IN (0,1));
