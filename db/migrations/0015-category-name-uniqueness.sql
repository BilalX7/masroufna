-- Existing template labels use ASCII English and Arabic. The application
-- supplies Unicode lowercase comparison keys for personalized names.
ALTER TABLE workspace_categories ADD COLUMN name_en_key TEXT;

ALTER TABLE workspace_categories ADD COLUMN name_ar_key TEXT;

CREATE UNIQUE INDEX workspace_categories_unique_en ON workspace_categories (
  workspace_id, type, COALESCE(name_en_key, LOWER(COALESCE(name_en, name_ar)))
);

CREATE UNIQUE INDEX workspace_categories_unique_ar ON workspace_categories (
  workspace_id, type, COALESCE(name_ar_key, LOWER(COALESCE(name_ar, name_en)))
);
