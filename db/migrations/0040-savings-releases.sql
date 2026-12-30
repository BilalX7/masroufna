ALTER TABLE savings_contributions RENAME TO savings_activity;
ALTER TABLE savings_activity ADD COLUMN kind TEXT NOT NULL DEFAULT 'contribution' CHECK (kind IN ('contribution', 'release'));

DROP INDEX savings_contributions_by_goal;
DROP INDEX savings_contributions_by_wallet;
CREATE INDEX savings_activity_by_goal ON savings_activity(goal_id);
CREATE INDEX savings_activity_by_wallet ON savings_activity(wallet_id, goal_id);
