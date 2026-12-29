CREATE TABLE debts (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id),
  other_party TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('we-owe', 'owed-to-us')),
  agreed_amount TEXT NOT NULL,
  currency TEXT NOT NULL CHECK (currency IN ('USD', 'LBP')),
  due_date TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX debts_workspace_order ON debts(workspace_id, direction, created_at DESC, id);
