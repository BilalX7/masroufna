ALTER TABLE wallets ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;
ALTER TABLE wallets ADD COLUMN creation_input TEXT;

UPDATE wallets SET creation_input = json_object(
  'name', name, 'currency', currency, 'type', type, 'openingBalance', opening_balance,
  'isDefault', json(CASE is_default WHEN 1 THEN 'true' ELSE 'false' END)
);

CREATE INDEX income_corrections_wallet ON income_corrections(json_extract(previous_values, '$.wallet.id'));
CREATE INDEX expense_corrections_wallet ON expense_corrections(json_extract(previous_values, '$.wallet.id'));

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
