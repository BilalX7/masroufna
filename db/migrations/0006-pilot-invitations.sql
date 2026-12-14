CREATE TABLE workspaces (
  id TEXT PRIMARY KEY NOT NULL
);

INSERT INTO workspaces (id)
SELECT household_id FROM household_members UNION SELECT household_id FROM expenses;

ALTER TABLE household_members ADD COLUMN sign_in_identity TEXT;

CREATE UNIQUE INDEX household_members_active_sign_in ON household_members(COALESCE(sign_in_identity, identity_id))
  WHERE active = 1 AND workspace_role IS NOT NULL;

CREATE TABLE pilot_invitations (
  id TEXT PRIMARY KEY NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  invited_identity TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  withdrawn_at INTEGER,
  accepted_member_id TEXT UNIQUE REFERENCES household_members(id),
  CHECK (withdrawn_at IS NULL OR accepted_member_id IS NULL)
);
