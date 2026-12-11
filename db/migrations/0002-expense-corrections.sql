ALTER TABLE expenses ADD COLUMN revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0);

CREATE TABLE expense_corrections (
  id TEXT PRIMARY KEY,
  expense_id TEXT NOT NULL REFERENCES expenses(id),
  revision INTEGER NOT NULL,
  corrected_by TEXT NOT NULL REFERENCES household_members(id),
  corrected_at TEXT NOT NULL,
  previous_values TEXT NOT NULL CHECK (json_valid(previous_values)),
  UNIQUE (expense_id, revision)
);
