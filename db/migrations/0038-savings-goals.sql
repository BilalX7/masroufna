CREATE TABLE savings_goals (
  id TEXT PRIMARY KEY NOT NULL,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id),
  name TEXT NOT NULL,
  target_amount TEXT NOT NULL,
  currency TEXT NOT NULL CHECK (currency IN ('USD', 'LBP')),
  deadline TEXT,
  revision INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  creation_input TEXT NOT NULL CHECK (json_valid(creation_input))
);

CREATE INDEX savings_goals_workspace_order ON savings_goals(workspace_id, created_at DESC, id);
