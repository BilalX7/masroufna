import type { CatalogCategory, CategoryCatalog } from "../shared/categories.ts";
import { requireActiveMembership } from "./workspace-memberships.ts";

export async function listWorkspaceCategories(db: D1Database, identity: string | null): Promise<CategoryCatalog> {
  const { workspaceId } = await requireActiveMembership(db, identity);
  const { results } = await db.prepare(`SELECT c.id, c.type, c.name_en AS nameEn, c.name_ar AS nameAr, c.icon, c.color, c.archived,
    CASE c.type
      WHEN 'expense' THEN (SELECT COUNT(*) FROM expenses e WHERE e.household_id = c.workspace_id AND e.category = c.id)
      WHEN 'income' THEN (SELECT COUNT(*) FROM income i WHERE i.household_id = c.workspace_id AND i.category = c.id)
    END AS associationCount
    FROM workspace_categories c WHERE c.workspace_id = ? ORDER BY c.type, c.id`)
    .bind(workspaceId).all<Omit<CatalogCategory, "archived"> & { archived: number }>();
  return { categories: results.map(category => ({ ...category, archived: category.archived === 1 })) };
}
