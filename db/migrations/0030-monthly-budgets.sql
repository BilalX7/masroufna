CREATE TABLE monthly_budgets (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id),
  month TEXT NOT NULL,
  overall_limit TEXT,
  revision INTEGER NOT NULL CHECK (revision > 0),
  PRIMARY KEY (workspace_id, month)
);
