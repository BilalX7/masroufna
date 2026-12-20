import { categoryColors, categoryIcons, type CatalogCategory, type CategoryCatalog, type CategoryInput } from "../shared/categories.ts";
import { activeWorkspaceMember, requireActiveMembership, requireWorkspaceOwner } from "./workspace-memberships.ts";
import { RequestError } from "./request-error.ts";

export const activeExpenseCategory = `EXISTS (SELECT 1 FROM workspace_categories WHERE workspace_id = ? AND id = ? AND type = 'expense' AND archived = 0)`;

export async function requireActiveExpenseCategory(db: D1Database, workspaceId: string, category: string) {
  const available = await db.prepare(`SELECT 1 WHERE ${activeExpenseCategory}`).bind(workspaceId, category).first();
  if (!available) throw new RequestError("category");
}

export async function expenseCategoryExists(db: D1Database, workspaceId: string, category: string) {
  return Boolean(await db.prepare("SELECT 1 FROM workspace_categories WHERE workspace_id = ? AND id = ? AND type = 'expense'").bind(workspaceId, category).first());
}

function categoryNameInput(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new RequestError("category-name");
  return value.trim() || null;
}

function validateCategory(input: unknown): CategoryInput {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new RequestError("request");
  const { type, nameEn, nameAr, icon, color, workspaceId } = input as Record<string, unknown>;
  if (type !== "expense" || workspaceId !== undefined) throw new RequestError("request");
  const en = categoryNameInput(nameEn);
  const ar = categoryNameInput(nameAr);
  if (!en && !ar) throw new RequestError("category-name");
  const selectedIcon = categoryIcons.find(choice => choice === icon);
  if (!selectedIcon) throw new RequestError("category-icon");
  const selectedColor = categoryColors.find(choice => choice === color);
  if (!selectedColor) throw new RequestError("category-color");
  return { type, nameEn: en, nameAr: ar, icon: selectedIcon, color: selectedColor };
}

export async function createWorkspaceCategory(db: D1Database, identity: string | null, input: unknown): Promise<CatalogCategory> {
  const actor = await requireWorkspaceOwner(db, identity);
  const category = validateCategory(input);
  const id = crypto.randomUUID();
  const { nameEn, nameAr, type, icon, color } = category;
  const enKey = (nameEn ?? nameAr)!.normalize("NFC").toLowerCase();
  const arKey = (nameAr ?? nameEn)!.normalize("NFC").toLowerCase();
  const created = await db.prepare(`INSERT INTO workspace_categories (workspace_id, id, type, name_en, name_ar, icon, color, name_en_key, name_ar_key)
    SELECT ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (${activeWorkspaceMember} AND workspace_role = 'owner')
    ON CONFLICT DO NOTHING RETURNING id`)
    .bind(actor.workspaceId, id, type, nameEn, nameAr, icon, color, enKey, arKey, actor.workspaceId, actor.id).first();
  if (!created) {
    const current = await requireWorkspaceOwner(db, identity);
    if (current.id !== actor.id || current.workspaceId !== actor.workspaceId) throw new RequestError("forbidden", 403);
    throw new RequestError("category-name-taken", 409);
  }
  return { id, ...category, archived: false, associationCount: 0 };
}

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
