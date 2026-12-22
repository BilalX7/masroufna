ALTER TABLE workspaces ADD COLUMN wallet_tracking_active INTEGER NOT NULL DEFAULT 0 CHECK (wallet_tracking_active IN (0, 1));

CREATE TABLE wallets (
  id TEXT PRIMARY KEY NOT NULL,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id),
  name TEXT NOT NULL,
  name_key TEXT NOT NULL,
  currency TEXT NOT NULL CHECK (currency IN ('USD', 'LBP')),
  type TEXT NOT NULL CHECK (type IN ('cash', 'bank', 'electronic', 'other')),
  opening_balance TEXT NOT NULL,
  opening_date TEXT NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
  archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1)),
  UNIQUE (workspace_id, name_key),
  CHECK (archived = 0 OR is_default = 0)
);

CREATE UNIQUE INDEX wallets_default_currency ON wallets(workspace_id, currency) WHERE is_default = 1;
