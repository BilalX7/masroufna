CREATE TABLE income (
  id TEXT PRIMARY KEY NOT NULL,
  household_id TEXT NOT NULL REFERENCES workspaces(id),
  recorder_id TEXT NOT NULL REFERENCES household_members(id),
  original_amount TEXT NOT NULL,
  currency TEXT NOT NULL CHECK (currency = 'USD'),
  received_on TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX income_workspace_received_on ON income(household_id, received_on DESC, created_at DESC, id DESC);
