CREATE TRIGGER savings_activity_deleted AFTER DELETE ON savings_activity
BEGIN
  UPDATE savings_goals SET activity_version = activity_version + 1 WHERE id = OLD.goal_id;
END;
