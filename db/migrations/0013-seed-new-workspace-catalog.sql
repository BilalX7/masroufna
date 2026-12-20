CREATE TRIGGER seed_workspace_category_catalog AFTER INSERT ON workspaces
BEGIN
  INSERT INTO workspace_categories (workspace_id, id, type, name_en, name_ar, icon, color)
  SELECT NEW.id, id, type, name_en, name_ar, icon, color FROM category_templates;
END;
