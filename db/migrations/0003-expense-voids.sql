CREATE TABLE expense_voids (
  expense_id TEXT PRIMARY KEY NOT NULL REFERENCES expenses(id),
  voided_by TEXT NOT NULL REFERENCES household_members(id),
  voided_at TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (length(trim(reason)) > 0)
);
