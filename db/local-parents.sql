INSERT OR IGNORE INTO workspaces (id) VALUES ('demo-household');

INSERT OR IGNORE INTO household_members (id, household_id, identity_id, role, name, name_ar, workspace_role) VALUES
  ('mom', 'demo-household', 'local-mom', 'parent', 'Mom', 'ماما', 'owner'),
  ('dad', 'demo-household', 'local-dad', 'parent', 'Dad', 'بابا', 'editor'),
  ('viewer', 'demo-household', 'local-viewer', 'parent', 'Demo Viewer', 'مشاهد تجريبي', 'viewer'),
  ('child', 'demo-household', 'local-child', 'child', 'Child', 'طفل', NULL);
