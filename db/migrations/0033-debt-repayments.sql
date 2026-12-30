CREATE TABLE debt_repayments (
  id TEXT PRIMARY KEY,
  debt_id TEXT NOT NULL REFERENCES debts(id),
  amount_minor INTEGER NOT NULL CHECK (typeof(amount_minor) = 'integer' AND amount_minor > 0),
  repaid_on TEXT NOT NULL,
  recorder_id TEXT NOT NULL REFERENCES household_members(id),
  created_at TEXT NOT NULL
);

CREATE INDEX debt_repayments_history ON debt_repayments(debt_id, repaid_on DESC, created_at DESC, id);
