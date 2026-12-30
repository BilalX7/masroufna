ALTER TABLE debts ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;
ALTER TABLE debt_repayments ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;

CREATE TABLE debt_corrections (
  id TEXT PRIMARY KEY,
  debt_id TEXT NOT NULL REFERENCES debts(id),
  repayment_id TEXT REFERENCES debt_repayments(id),
  revision INTEGER NOT NULL,
  corrected_by TEXT NOT NULL REFERENCES household_members(id),
  corrected_at TEXT NOT NULL,
  previous_values TEXT NOT NULL,
  submission_key TEXT UNIQUE
);

CREATE INDEX debt_corrections_history ON debt_corrections(debt_id, revision DESC, id);
