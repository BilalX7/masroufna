CREATE TRIGGER remove_deleted_repayment_history BEFORE DELETE ON debt_repayments
BEGIN
  INSERT INTO deleted_debt_record_ids (id) VALUES (OLD.id);
  DELETE FROM debt_corrections WHERE repayment_id = OLD.id;
END;
