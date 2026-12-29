ALTER TABLE monthly_budgets ADD COLUMN category_limits TEXT NOT NULL DEFAULT '{}'
  CHECK (json_valid(category_limits) AND json_type(category_limits) = 'object');
