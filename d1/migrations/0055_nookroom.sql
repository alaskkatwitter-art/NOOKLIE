CREATE TABLE nookrooms (
  owner_id TEXT PRIMARY KEY REFERENCES auth_accounts(id) ON DELETE CASCADE,
  invitation TEXT NOT NULL UNIQUE,
  decor TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(decor) AND json_type(decor)='object'),
  revision INTEGER NOT NULL DEFAULT 0
) STRICT;

CREATE TABLE nookroom_claims (
  owner_id TEXT NOT NULL REFERENCES nookrooms(owner_id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  mission TEXT NOT NULL CHECK(mission IN ('read','save','write','invite')),
  PRIMARY KEY (owner_id,month,mission)
) STRICT;

CREATE TABLE nookroom_invitation_visits (
  owner_id TEXT NOT NULL REFERENCES nookrooms(owner_id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  visitor_id TEXT NOT NULL REFERENCES auth_accounts(id) ON DELETE CASCADE,
  PRIMARY KEY (owner_id,month,visitor_id),
  CHECK(owner_id<>visitor_id)
) STRICT;

CREATE INDEX nookroom_invitation_visitors ON nookroom_invitation_visits(visitor_id);
