CREATE TRIGGER savings_activity_corrected AFTER UPDATE OF amount, wallet_id ON savings_activity
BEGIN
  UPDATE savings_goals SET activity_version = activity_version + 1 WHERE id = NEW.goal_id;
END;
