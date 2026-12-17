ALTER TABLE income ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;

CREATE TABLE income_corrections (
  id TEXT PRIMARY KEY NOT NULL,
  income_id TEXT NOT NULL REFERENCES income(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL,
  corrected_by TEXT NOT NULL REFERENCES household_members(id),
  corrected_at TEXT NOT NULL,
  previous_values TEXT NOT NULL,
  UNIQUE (income_id, revision)
);
