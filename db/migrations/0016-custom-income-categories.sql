CREATE TABLE income_with_catalog_category (
  id TEXT PRIMARY KEY NOT NULL,
  household_id TEXT NOT NULL REFERENCES workspaces(id),
  recorder_id TEXT NOT NULL REFERENCES household_members(id),
  original_amount TEXT NOT NULL,
  currency TEXT NOT NULL CHECK (currency IN ('USD', 'LBP')),
  received_on TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL,
  rate TEXT,
  revision INTEGER NOT NULL DEFAULT 0,
  category TEXT NOT NULL DEFAULT 'income-uncategorized' CHECK (length(category) > 0),
  CHECK ((currency = 'USD' AND rate IS NULL) OR (currency = 'LBP' AND rate IS NOT NULL AND CAST(rate AS REAL) > 0))
);

INSERT INTO income_with_catalog_category (id, household_id, recorder_id, original_amount, currency, received_on, note, created_at, rate, revision, category)
SELECT id, household_id, recorder_id, original_amount, currency, received_on, note, created_at, rate, revision, category FROM income;

-- Copy Corrections before dropping the original parent table to preserve the cascading history.
CREATE TABLE income_corrections_with_catalog_category (
  id TEXT PRIMARY KEY NOT NULL,
  income_id TEXT NOT NULL REFERENCES income_with_catalog_category(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL,
  corrected_by TEXT NOT NULL REFERENCES household_members(id),
  corrected_at TEXT NOT NULL,
  previous_values TEXT NOT NULL,
  UNIQUE (income_id, revision)
);

INSERT INTO income_corrections_with_catalog_category (id, income_id, revision, corrected_by, corrected_at, previous_values)
SELECT id, income_id, revision, corrected_by, corrected_at, previous_values FROM income_corrections;

DROP TABLE income_corrections;
DROP TABLE income;
ALTER TABLE income_with_catalog_category RENAME TO income;
ALTER TABLE income_corrections_with_catalog_category RENAME TO income_corrections;

CREATE INDEX income_workspace_received_on ON income(household_id, received_on DESC, created_at DESC, id DESC);
