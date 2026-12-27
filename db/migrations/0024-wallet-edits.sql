ALTER TABLE wallets ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;

CREATE TABLE wallet_edits (
  id TEXT PRIMARY KEY NOT NULL,
  submission_id TEXT NOT NULL UNIQUE,
  wallet_id TEXT NOT NULL REFERENCES wallets(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL,
  input TEXT NOT NULL,
  edited_by TEXT NOT NULL REFERENCES household_members(id),
  edited_at TEXT NOT NULL,
  previous_currency TEXT,
  previous_opening_balance TEXT,
  UNIQUE (wallet_id, revision)
);
