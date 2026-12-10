CREATE TABLE household_members (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL,
  identity_id TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('parent', 'child')),
  name TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1))
);

CREATE TABLE expenses (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL,
  category TEXT NOT NULL,
  recorder_id TEXT NOT NULL REFERENCES household_members(id),
  billing_from TEXT,
  billing_through TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE payments (
  id TEXT PRIMARY KEY,
  expense_id TEXT NOT NULL UNIQUE REFERENCES expenses(id),
  payer_id TEXT NOT NULL REFERENCES household_members(id),
  paid_on TEXT NOT NULL,
  original_amount TEXT NOT NULL,
  currency TEXT NOT NULL CHECK (currency IN ('USD', 'LBP')),
  rate TEXT,
  CHECK ((currency = 'LBP' AND rate IS NOT NULL) OR (currency = 'USD' AND rate IS NULL))
);

CREATE INDEX expenses_household ON expenses(household_id);
CREATE INDEX payments_paid_on ON payments(paid_on);
