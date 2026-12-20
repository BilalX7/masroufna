-- Workspaces created between the catalog backfill and trigger installation
-- need the same starter catalog. The trigger now covers all later creations.
INSERT OR IGNORE INTO workspace_categories (workspace_id, id, type, name_en, name_ar, icon, color)
SELECT workspaces.id, category_templates.id, type, name_en, name_ar, icon, color
FROM workspaces CROSS JOIN category_templates
WHERE NOT EXISTS (SELECT 1 FROM workspace_categories WHERE workspace_id = workspaces.id);
