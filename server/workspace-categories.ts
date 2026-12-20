import { categoryColors, categoryIcons, type CatalogCategory, type CategoryCatalog, type CategoryPresentationInput } from "../shared/categories.ts";
import { activeWorkspaceMember, assertSameMembership, requireActiveMembership, requireWorkspaceOwner } from "./workspace-memberships.ts";
import { RequestError } from "./request-error.ts";
import type { TransactionType } from "../shared/transactions.ts";

export function activeCategory(type: TransactionType) {
  return `EXISTS (SELECT 1 FROM workspace_categories WHERE workspace_id = ? AND id = ? AND type = '${type}' AND archived = 0)`;
}

// A Correction can retain the assignment on its reviewed row even after archival.
export function retainedOrActiveCategory(type: TransactionType) {
  return `(category = ? OR ${activeCategory(type)})`;
}

export async function requireActiveCategory(db: D1Database, workspaceId: string, category: string, type: TransactionType) {
  const available = await db.prepare(`SELECT 1 WHERE ${activeCategory(type)}`).bind(workspaceId, category).first();
  if (!available) throw new RequestError(type === "expense" ? "category" : "income-category");
}

export async function catalogCategoryType(db: D1Database, workspaceId: string, category: string) {
  return db.prepare("SELECT type FROM workspace_categories WHERE workspace_id = ? AND id = ?").bind(workspaceId, category).first<TransactionType>("type");
}

function categoryNameInput(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new RequestError("category-name");
  return value.trim() || null;
}

function categoryFields(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new RequestError("request");
  const fields = input as Record<string, unknown>;
  if (fields.workspaceId !== undefined || fields.id !== undefined || fields.archived !== undefined) throw new RequestError("request");
  return fields;
}

function validatePresentation({ nameEn, nameAr, icon, color }: Record<string, unknown>): CategoryPresentationInput {
  const en = categoryNameInput(nameEn);
  const ar = categoryNameInput(nameAr);
  if (!en && !ar) throw new RequestError("category-name");
  const selectedIcon = categoryIcons.find(choice => choice === icon);
  if (!selectedIcon) throw new RequestError("category-icon");
  const selectedColor = categoryColors.find(choice => choice === color);
  if (!selectedColor) throw new RequestError("category-color");
  return { nameEn: en, nameAr: ar, icon: selectedIcon, color: selectedColor };
}

function presentationValues({ nameEn, nameAr, icon, color }: CategoryPresentationInput) {
  const enKey = (nameEn ?? nameAr)!.normalize("NFC").toLowerCase();
  const arKey = (nameAr ?? nameEn)!.normalize("NFC").toLowerCase();
  return [nameEn, nameAr, icon, color, enKey, arKey];
}

const ownerStillActive = `EXISTS (${activeWorkspaceMember} AND workspace_role = 'owner')`;

export async function createWorkspaceCategory(db: D1Database, identity: string | null, input: unknown): Promise<CatalogCategory> {
  const actor = await requireWorkspaceOwner(db, identity);
  const fields = categoryFields(input);
  const { type } = fields;
  if (type !== "expense" && type !== "income") throw new RequestError("request");
  const category = validatePresentation(fields);
  const id = crypto.randomUUID();
  const created = await db.prepare(`INSERT INTO workspace_categories (workspace_id, id, type, name_en, name_ar, icon, color, name_en_key, name_ar_key)
    SELECT ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE ${ownerStillActive}
    ON CONFLICT DO NOTHING RETURNING id`)
    .bind(actor.workspaceId, id, type, ...presentationValues(category), actor.workspaceId, actor.id).first();
  if (!created) {
    const current = await requireWorkspaceOwner(db, identity);
    assertSameMembership(actor, current);
    throw new RequestError("category-name-taken", 409);
  }
  return { id, type, ...category, archived: false, associationCount: 0 };
}

type CategoryRow = Omit<CatalogCategory, "archived"> & { archived: number };
const categoryProjection = `id, type, name_en AS nameEn, name_ar AS nameAr, icon, color, archived,
    CASE type
      WHEN 'expense' THEN (SELECT COUNT(*) FROM expenses e WHERE e.household_id = workspace_categories.workspace_id AND e.category = workspace_categories.id)
      WHEN 'income' THEN (SELECT COUNT(*) FROM income i WHERE i.household_id = workspace_categories.workspace_id AND i.category = workspace_categories.id)
    END AS associationCount`;

function catalogCategory(row: CategoryRow): CatalogCategory {
  return { ...row, archived: row.archived === 1 };
}

export async function updateWorkspaceCategory(db: D1Database, identity: string | null, id: string, input: unknown): Promise<CatalogCategory> {
  const actor = await requireWorkspaceOwner(db, identity);
  const fields = categoryFields(input);
  if (fields.type !== undefined) throw new RequestError("request");
  const category = validatePresentation(fields);
  const updated = await db.prepare(`UPDATE OR IGNORE workspace_categories
    SET name_en = ?, name_ar = ?, icon = ?, color = ?, name_en_key = ?, name_ar_key = ?
    WHERE workspace_id = ? AND id = ? AND ${ownerStillActive}
    RETURNING ${categoryProjection}`)
    .bind(...presentationValues(category), actor.workspaceId, id, actor.workspaceId, actor.id).first<CategoryRow>();
  if (!updated) {
    assertSameMembership(actor, await requireWorkspaceOwner(db, identity));
    if (!await catalogCategoryType(db, actor.workspaceId, id)) throw new RequestError("category-unavailable", 404);
    throw new RequestError("category-name-taken", 409);
  }
  return catalogCategory(updated);
}

export async function setWorkspaceCategoryArchived(db: D1Database, identity: string | null, id: string, input: unknown): Promise<CatalogCategory> {
  const actor = await requireWorkspaceOwner(db, identity);
  if (!input || typeof input !== "object" || Array.isArray(input) || !("archived" in input) || typeof input.archived !== "boolean" || Object.keys(input).length !== 1) throw new RequestError("request");
  const archived = Number(input.archived);
  const updated = await db.prepare(`UPDATE workspace_categories SET archived = ?
    WHERE workspace_id = ? AND id = ? AND ${ownerStillActive}
      AND (? = 0 OR archived = 1 OR EXISTS (
        SELECT 1 FROM workspace_categories other WHERE other.workspace_id = workspace_categories.workspace_id
          AND other.type = workspace_categories.type AND other.id <> workspace_categories.id AND other.archived = 0
      )) RETURNING ${categoryProjection}`)
    .bind(archived, actor.workspaceId, id, actor.workspaceId, actor.id, archived).first<CategoryRow>();
  if (!updated) {
    assertSameMembership(actor, await requireWorkspaceOwner(db, identity));
    if (!await catalogCategoryType(db, actor.workspaceId, id)) throw new RequestError("category-unavailable", 404);
    throw new RequestError("category-last-active", 409);
  }
  return catalogCategory(updated);
}

export async function listWorkspaceCategories(db: D1Database, identity: string | null): Promise<CategoryCatalog> {
  const { workspaceId } = await requireActiveMembership(db, identity);
  const { results } = await db.prepare(`SELECT ${categoryProjection} FROM workspace_categories WHERE workspace_id = ? ORDER BY type, id`)
    .bind(workspaceId).all<CategoryRow>();
  return { categories: results.map(catalogCategory) };
}
