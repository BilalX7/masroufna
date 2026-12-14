ALTER TABLE household_members ADD COLUMN workspace_role TEXT
  CHECK (workspace_role IS NULL OR (role = 'parent' AND workspace_role IN ('owner', 'editor', 'viewer')));

CREATE UNIQUE INDEX household_members_active_owner ON household_members(household_id)
  WHERE active = 1 AND workspace_role = 'owner';

UPDATE household_members
SET workspace_role = CASE id WHEN 'mom' THEN 'owner' WHEN 'dad' THEN 'editor' END
WHERE household_id = 'demo-household' AND role = 'parent' AND active = 1 AND id IN ('mom', 'dad');
