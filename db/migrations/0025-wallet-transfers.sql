CREATE TABLE wallet_transfers (
  id TEXT PRIMARY KEY NOT NULL,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id),
  from_wallet_id TEXT NOT NULL REFERENCES wallets(id),
  to_wallet_id TEXT NOT NULL REFERENCES wallets(id),
  currency TEXT NOT NULL CHECK (currency IN ('USD', 'LBP')),
  original_amount TEXT NOT NULL,
  effective_date TEXT NOT NULL,
  note TEXT,
  recorder_id TEXT NOT NULL REFERENCES household_members(id),
  created_at TEXT NOT NULL,
  creation_input TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0,
  CHECK (from_wallet_id <> to_wallet_id)
);

CREATE INDEX transfers_from_wallet ON wallet_transfers(from_wallet_id);
CREATE INDEX transfers_to_wallet ON wallet_transfers(to_wallet_id);
CREATE INDEX transfers_workspace_date ON wallet_transfers(workspace_id, effective_date);

CREATE TABLE transfer_submissions (
  id TEXT PRIMARY KEY NOT NULL
);

CREATE TABLE transfer_corrections (
  id TEXT PRIMARY KEY NOT NULL,
  transfer_id TEXT NOT NULL REFERENCES wallet_transfers(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL,
  corrected_by TEXT NOT NULL REFERENCES household_members(id),
  corrected_at TEXT NOT NULL,
  previous_values TEXT NOT NULL CHECK (json_valid(previous_values)),
  UNIQUE (transfer_id, revision)
);

CREATE INDEX transfer_corrections_from_wallet ON transfer_corrections(json_extract(previous_values, '$.fromWalletId'));
CREATE INDEX transfer_corrections_to_wallet ON transfer_corrections(json_extract(previous_values, '$.toWalletId'));
