import { adjacentMonth } from "../shared/calendar.ts";
import { firstMonth, isMonth } from "../shared/expenses.ts";
import { hasBudgetLimits, parseBudgetLimit, type MonthlyBudget, type PreviousBudgetOffer } from "../shared/monthly-budgets.ts";
import { RequestError } from "./request-error.ts";
import { requireReviewedRevision } from "./request-revision.ts";
import { activeWorkspaceMember, assertSameMembership, requireActiveMembership, requireWorkspaceOwner, type Membership } from "./workspace-memberships.ts";

type BudgetRow = Omit<MonthlyBudget, "categoryLimits"> & { categoryLimits: string };
const budgetFields = "overall_limit AS overallLimit, category_limits AS categoryLimits, revision";

function monthlyBudget(row: BudgetRow): MonthlyBudget {
  return { ...row, categoryLimits: JSON.parse(row.categoryLimits) };
}

export class CategoryBudgetFieldError extends RequestError {
  readonly categoryIds: string[];

  constructor(code: "amount" | "budget-category-unavailable", categoryIds: string[]) {
    super(code, code === "amount" ? 400 : 409);
    this.categoryIds = categoryIds;
  }
}

function parseCategoryLimits(input: unknown): MonthlyBudget["categoryLimits"] {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new RequestError("request");
  const limits: [string, string][] = [];
  const invalid: string[] = [];
  for (const [categoryId, value] of Object.entries(input)) {
    const amount = parseBudgetLimit(value);
    if (amount === undefined) invalid.push(categoryId);
    if (amount != null) limits.push([categoryId, amount]);
  }
  if (invalid.length) throw new CategoryBudgetFieldError("amount", invalid);
  return Object.fromEntries(limits);
}

// The same rule identifies unavailable fields after a failed save and guards the write itself.
const unavailableCategories = `SELECT proposed.key AS id FROM json_each(?) proposed
  LEFT JOIN workspace_categories category ON category.workspace_id = ? AND category.id = proposed.key
  LEFT JOIN json_each(?) saved ON saved.key = proposed.key
  WHERE category.id IS NULL OR category.type <> 'expense'
    OR (category.archived = 1 AND saved.value IS NOT proposed.value)`;

export async function readMonthlyBudget(db: D1Database, identity: string | null, month: unknown): Promise<MonthlyBudget> {
  const member = await requireActiveMembership(db, identity);
  if (!isMonth(month)) throw new RequestError("month");
  return readBudget(db, member, month);
}

export async function readPreviousMonthlyBudget(db: D1Database, identity: string | null, month: unknown): Promise<PreviousBudgetOffer> {
  const owner = await requireWorkspaceOwner(db, identity);
  if (!isMonth(month)) throw new RequestError("month");
  const sourceMonth = month === firstMonth ? null : adjacentMonth(month, -1);

  // Read eligibility for both months and the current Category Catalog in one snapshot.
  const result = await db.prepare(`SELECT
    target.overall_limit IS NOT NULL OR EXISTS (SELECT 1 FROM json_each(target.category_limits)) AS targetHasLimits,
    source.overall_limit AS overallLimit,
    (SELECT json_group_object(saved.key, saved.value)
      FROM json_each(source.category_limits) saved
      JOIN workspace_categories category ON category.workspace_id = workspace.id AND category.id = saved.key
      WHERE category.type = 'expense' AND category.archived = 0) AS categoryLimits
    FROM workspaces workspace
    LEFT JOIN monthly_budgets target ON target.workspace_id = workspace.id AND target.month = ?
    LEFT JOIN monthly_budgets source ON source.workspace_id = workspace.id AND source.month = ?
    WHERE workspace.id = ? AND EXISTS (${activeWorkspaceMember} AND workspace_role = 'owner')`)
    .bind(month, sourceMonth, owner.workspaceId, owner.workspaceId, owner.id)
    .first<{ targetHasLimits: number; overallLimit: string | null; categoryLimits: string }>();
  if (!result) throw new RequestError("forbidden", 403);
  if (result.targetHasLimits) return { status: "planned" };
  if (sourceMonth === null) return { status: "earliest" };

  const limits = { overallLimit: result.overallLimit, categoryLimits: JSON.parse(result.categoryLimits) };
  return hasBudgetLimits(limits) ? { status: "ready", sourceMonth, limits } : { status: "empty" };
}

async function readBudget(db: D1Database, member: Membership, month: string): Promise<MonthlyBudget> {
  const result = await db.prepare(`SELECT budget.overall_limit AS overallLimit,
    COALESCE(budget.category_limits, '{}') AS categoryLimits, COALESCE(budget.revision, 0) AS revision
    FROM workspaces workspace LEFT JOIN monthly_budgets budget ON budget.workspace_id = workspace.id AND budget.month = ?
    WHERE workspace.id = ? AND EXISTS (${activeWorkspaceMember})`)
    .bind(month, member.workspaceId, member.workspaceId, member.id).first<BudgetRow>();
  if (!result) throw new RequestError("forbidden", 403);
  return monthlyBudget(result);
}

export async function saveMonthlyBudget(db: D1Database, identity: string | null, month: unknown, input: unknown): Promise<MonthlyBudget> {
  const owner = await requireWorkspaceOwner(db, identity);
  if (!isMonth(month)) throw new RequestError("month");
  const overallLimit = parseBudgetLimit(input && typeof input === "object" && "overallLimit" in input ? input.overallLimit : undefined);
  if (overallLimit === undefined) throw new RequestError("amount");
  const current = await readBudget(db, owner, month);
  const revision = requireReviewedRevision(input, current.revision);
  // Clients from the overall-limit slice can still update the overall limit alone.
  const categoryLimits = input && typeof input === "object" && "categoryLimits" in input
    ? parseCategoryLimits(input.categoryLimits) : current.categoryLimits;
  const proposedLimits = JSON.stringify(categoryLimits);
  const categoryBindings = [proposedLimits, owner.workspaceId, JSON.stringify(current.categoryLimits)];

  // Keep the revision after clearing the limit so a draft based on an earlier empty month stays stale.
  const saved = await db.prepare(`INSERT INTO monthly_budgets (workspace_id, month, overall_limit, revision, category_limits)
    SELECT ?, ?, ?, ? + 1, ?
    WHERE EXISTS (${activeWorkspaceMember} AND workspace_role = 'owner')
      AND COALESCE((SELECT revision FROM monthly_budgets WHERE workspace_id = ? AND month = ?), 0) = ?
      AND NOT EXISTS (${unavailableCategories})
    ON CONFLICT (workspace_id, month) DO UPDATE
      SET overall_limit = excluded.overall_limit, revision = excluded.revision, category_limits = excluded.category_limits
    RETURNING ${budgetFields}`)
    .bind(owner.workspaceId, month, overallLimit, revision, proposedLimits, owner.workspaceId, owner.id,
      owner.workspaceId, month, revision, ...categoryBindings)
    .first<BudgetRow>();
  if (saved) return monthlyBudget(saved);
  assertSameMembership(owner, await requireWorkspaceOwner(db, identity));
  requireReviewedRevision(input, (await readBudget(db, owner, month)).revision);
  const { results } = await db.prepare(unavailableCategories).bind(...categoryBindings).all<{ id: string }>();
  if (results.length) throw new CategoryBudgetFieldError("budget-category-unavailable", results.map(row => row.id));
  throw new RequestError("conflict", 409);
}
