CREATE TABLE category_templates (
  id TEXT PRIMARY KEY NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('expense', 'income')),
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  icon TEXT NOT NULL,
  color TEXT NOT NULL
);

INSERT INTO category_templates (id, type, name_en, name_ar, icon, color) VALUES
  ('electricity', 'expense', 'Electricity (EDL)', 'كهرباء لبنان', 'Zap', 'cat-3'),
  ('water', 'expense', 'Water', 'المياه', 'Droplets', 'cat-4'),
  ('internet', 'expense', 'Internet', 'الإنترنت', 'Wifi', 'cat-5'),
  ('rent', 'expense', 'Rent', 'الإيجار', 'Home', 'cat-2'),
  ('school-fees', 'expense', 'School fees', 'الأقساط المدرسية', 'GraduationCap', 'cat-8'),
  ('school-bus', 'expense', 'School bus', 'باص المدرسة', 'BusFront', 'cat-8'),
  ('tutoring', 'expense', 'Tutoring', 'دروس خصوصية', 'BookOpen', 'cat-8'),
  ('fuel', 'expense', 'Fuel', 'الوقود', 'Fuel', 'cat-6'),
  ('groceries', 'expense', 'Groceries', 'مشتريات البقالة', 'ShoppingBasket', 'cat-1'),
  ('eating-out', 'expense', 'Eating out', 'أكل برا البيت', 'UtensilsCrossed', 'cat-9'),
  ('health', 'expense', 'Health', 'الصحة', 'HeartPulse', 'cat-7'),
  ('education', 'expense', 'Education', 'التعليم', 'GraduationCap', 'cat-8'),
  ('clothing', 'expense', 'Clothing', 'الملابس', 'Shirt', 'cat-10'),
  ('home', 'expense', 'Home & Furniture', 'البيت والأثاث', 'Sofa', 'cat-11'),
  ('family', 'expense', 'Family & Gifts', 'العائلة والهدايا', 'Gift', 'cat-12'),
  ('savings', 'expense', 'Savings', 'الادّخار', 'PiggyBank', 'cat-13'),
  ('other', 'expense', 'Other', 'أخرى', 'Shapes', 'cat-14'),
  ('income-salary', 'income', 'Salary', 'الراتب', 'BriefcaseBusiness', 'cat-13'),
  ('income-freelance', 'income', 'Freelance', 'عمل حر', 'Laptop', 'cat-8'),
  ('income-business', 'income', 'Business', 'أعمال تجارية', 'Building2', 'cat-2'),
  ('income-rental', 'income', 'Rental Income', 'دخل الإيجار', 'Home', 'cat-11'),
  ('income-gifts-support', 'income', 'Gifts & Family Support', 'هدايا ودعم عائلي', 'Gift', 'cat-12'),
  ('income-investment', 'income', 'Investment Income', 'دخل الاستثمارات', 'ChartNoAxesCombined', 'cat-1'),
  ('income-other', 'income', 'Other', 'أخرى', 'Shapes', 'cat-14');

CREATE TABLE workspace_categories (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id),
  id TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('expense', 'income')),
  name_en TEXT,
  name_ar TEXT,
  icon TEXT NOT NULL,
  color TEXT NOT NULL CHECK (color IN ('cat-1', 'cat-2', 'cat-3', 'cat-4', 'cat-5', 'cat-6', 'cat-7', 'cat-8', 'cat-9', 'cat-10', 'cat-11', 'cat-12', 'cat-13', 'cat-14')),
  archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1)),
  PRIMARY KEY (workspace_id, id),
  CHECK (COALESCE(LENGTH(TRIM(name_en)), 0) > 0 OR COALESCE(LENGTH(TRIM(name_ar)), 0) > 0)
);

INSERT INTO workspace_categories (workspace_id, id, type, name_en, name_ar, icon, color)
SELECT workspaces.id, category_templates.id, type, name_en, name_ar, icon, color
FROM workspaces CROSS JOIN category_templates;
