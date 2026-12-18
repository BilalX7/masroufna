ALTER TABLE income ADD COLUMN category TEXT NOT NULL DEFAULT 'income-uncategorized'
  CHECK (category IN (
    'income-salary', 'income-freelance', 'income-business', 'income-rental',
    'income-gifts-support', 'income-investment', 'income-other', 'income-uncategorized'
  ));
