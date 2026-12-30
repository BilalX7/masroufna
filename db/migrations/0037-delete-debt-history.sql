CREATE TRIGGER remove_deleted_debt_history BEFORE DELETE ON debts
BEGIN
  INSERT INTO deleted_debt_record_ids (id) VALUES (OLD.id);
  DELETE FROM debt_corrections WHERE debt_id = OLD.id;
  DELETE FROM debt_repayments WHERE debt_id = OLD.id;
END;
