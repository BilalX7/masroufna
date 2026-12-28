CREATE TABLE wallet_lifecycle_submissions (
  id TEXT PRIMARY KEY NOT NULL,
  submission_id TEXT NOT NULL UNIQUE,
  wallet_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id),
  action TEXT NOT NULL CHECK (action IN ('archive', 'restore', 'delete')),
  input TEXT NOT NULL CHECK (json_valid(input))
);

CREATE INDEX wallet_deletion_receipts ON wallet_lifecycle_submissions(workspace_id, wallet_id) WHERE action = 'delete';
