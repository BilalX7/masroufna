-- Keep the Wallet identity and name in history even when the Wallet is later retired.
CREATE TABLE savings_contributions (
  id TEXT PRIMARY KEY NOT NULL,
  goal_id TEXT NOT NULL REFERENCES savings_goals(id),
  wallet_id TEXT NOT NULL,
  wallet_name TEXT NOT NULL,
  amount TEXT NOT NULL,
  recorded_by TEXT NOT NULL REFERENCES household_members(id),
  recorded_at TEXT NOT NULL
);

CREATE INDEX savings_contributions_by_goal ON savings_contributions(goal_id, recorded_at DESC);
CREATE INDEX savings_contributions_by_wallet ON savings_contributions(wallet_id);
