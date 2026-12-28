CREATE TABLE adjustment_submissions (
  id TEXT PRIMARY KEY NOT NULL
);

CREATE TABLE wallet_adjustments (
  id TEXT PRIMARY KEY NOT NULL REFERENCES adjustment_submissions(id),
  workspace_id TEXT NOT NULL REFERENCES workspaces(id),
  wallet_id TEXT NOT NULL REFERENCES wallets(id),
  currency TEXT NOT NULL CHECK (currency IN ('USD', 'LBP')),
  prior_balance TEXT NOT NULL,
  counted_amount TEXT NOT NULL,
  original_amount TEXT NOT NULL CHECK (original_amount <> '0'),
  reason TEXT NOT NULL CHECK (length(trim(reason)) > 0),
  effective_date TEXT NOT NULL,
  recorder_id TEXT NOT NULL REFERENCES household_members(id),
  created_at TEXT NOT NULL,
  creation_input TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX adjustments_wallet ON wallet_adjustments(wallet_id);
CREATE INDEX adjustments_workspace_date ON wallet_adjustments(workspace_id, effective_date);

CREATE TABLE adjustment_corrections (
  id TEXT PRIMARY KEY NOT NULL,
  adjustment_id TEXT NOT NULL REFERENCES wallet_adjustments(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL,
  corrected_by TEXT NOT NULL REFERENCES household_members(id),
  corrected_at TEXT NOT NULL,
  previous_values TEXT NOT NULL CHECK (json_valid(previous_values)),
  UNIQUE (adjustment_id, revision)
);
