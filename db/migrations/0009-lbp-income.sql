CREATE TABLE income_with_rate (
  id TEXT PRIMARY KEY NOT NULL,
  household_id TEXT NOT NULL REFERENCES workspaces(id),
  recorder_id TEXT NOT NULL REFERENCES household_members(id),
  original_amount TEXT NOT NULL,
  currency TEXT NOT NULL CHECK (currency IN ('USD', 'LBP')),
  received_on TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL,
  rate TEXT,
  CHECK ((currency = 'USD' AND rate IS NULL) OR (currency = 'LBP' AND rate IS NOT NULL AND CAST(rate AS REAL) > 0))
);

INSERT INTO income_with_rate (id, household_id, recorder_id, original_amount, currency, received_on, note, created_at)
SELECT id, household_id, recorder_id, original_amount, currency, received_on, note, created_at FROM income;

DROP TABLE income;
ALTER TABLE income_with_rate RENAME TO income;

CREATE INDEX income_workspace_received_on ON income(household_id, received_on DESC, created_at DESC, id DESC);
