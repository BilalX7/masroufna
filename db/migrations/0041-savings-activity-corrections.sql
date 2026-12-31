ALTER TABLE savings_activity ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;
ALTER TABLE savings_activity ADD COLUMN original_input TEXT;
UPDATE savings_activity SET original_input = json_array(wallet_id, amount);

ALTER TABLE savings_goals ADD COLUMN activity_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE savings_goals ADD COLUMN currency_locked INTEGER NOT NULL DEFAULT 0;
UPDATE savings_goals SET currency_locked = 1
WHERE EXISTS (SELECT 1 FROM savings_activity WHERE goal_id = savings_goals.id AND kind = 'contribution');

CREATE TABLE savings_activity_corrections (
  id TEXT PRIMARY KEY NOT NULL,
  activity_id TEXT NOT NULL REFERENCES savings_activity(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL,
  corrected_by TEXT NOT NULL REFERENCES household_members(id),
  corrected_at TEXT NOT NULL,
  previous_values TEXT NOT NULL CHECK (json_valid(previous_values)),
  request_input TEXT,
  UNIQUE (activity_id, revision)
);

-- Retain only the identity and confirmation needed to recognize retries.
CREATE TABLE deleted_savings_activity (
  id TEXT PRIMARY KEY NOT NULL,
  goal_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  deleted_by TEXT NOT NULL
);
