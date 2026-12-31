CREATE TRIGGER savings_activity_recorded AFTER INSERT ON savings_activity
BEGIN
  UPDATE savings_goals SET activity_version = activity_version + 1,
    currency_locked = CASE WHEN NEW.kind = 'contribution' THEN 1 ELSE currency_locked END
  WHERE id = NEW.goal_id;
END;
