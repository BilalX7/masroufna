CREATE TABLE workspace_invitations (
  id TEXT PRIMARY KEY NOT NULL,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id),
  token_hash TEXT NOT NULL UNIQUE,
  invited_identity TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('editor', 'viewer')),
  expires_at INTEGER NOT NULL,
  withdrawn_at INTEGER,
  accepted_member_id TEXT UNIQUE REFERENCES household_members(id),
  CHECK (withdrawn_at IS NULL OR accepted_member_id IS NULL)
);

CREATE INDEX workspace_invitations_pending ON workspace_invitations(workspace_id, expires_at)
  WHERE accepted_member_id IS NULL AND withdrawn_at IS NULL;
