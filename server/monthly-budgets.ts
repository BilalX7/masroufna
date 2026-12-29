import { isMonth } from "../shared/expenses.ts";
import type { MonthlyBudget } from "../shared/monthly-budgets.ts";
import { parseAmount } from "../shared/money.ts";
import { RequestError } from "./request-error.ts";
import { requireReviewedRevision } from "./request-revision.ts";
import { activeWorkspaceMember, assertSameMembership, requireActiveMembership, requireWorkspaceOwner } from "./workspace-memberships.ts";

export async function readMonthlyBudget(db: D1Database, identity: string | null, month: unknown): Promise<MonthlyBudget> {
  const member = await requireActiveMembership(db, identity);
  if (!isMonth(month)) throw new RequestError("month");
  const result = await db.prepare(`SELECT budget.overall_limit AS overallLimit, COALESCE(budget.revision, 0) AS revision
    FROM workspaces workspace LEFT JOIN monthly_budgets budget ON budget.workspace_id = workspace.id AND budget.month = ?
    WHERE workspace.id = ? AND EXISTS (${activeWorkspaceMember})`)
    .bind(month, member.workspaceId, member.workspaceId, member.id).first<MonthlyBudget>();
  if (!result) throw new RequestError("forbidden", 403);
  return result;
}

export async function saveMonthlyBudget(db: D1Database, identity: string | null, month: unknown, input: unknown): Promise<MonthlyBudget> {
  const owner = await requireWorkspaceOwner(db, identity);
  if (!isMonth(month)) throw new RequestError("month");
  const amount = input && typeof input === "object" && "overallLimit" in input ? input.overallLimit : undefined;
  const blank = typeof amount === "string" && amount.length <= 64 && amount.trim() === "";
  const overallLimit = blank ? null : parseAmount(amount);
  if (!blank && overallLimit === null) throw new RequestError("amount");
  const current = await readMonthlyBudget(db, identity, month);
  const revision = requireReviewedRevision(input, current.revision);

  // Keep the revision after clearing the limit so a draft based on an earlier empty month stays stale.
  const saved = await db.prepare(`INSERT INTO monthly_budgets (workspace_id, month, overall_limit, revision)
    SELECT ?, ?, ?, ? + 1
    WHERE EXISTS (${activeWorkspaceMember} AND workspace_role = 'owner')
      AND COALESCE((SELECT revision FROM monthly_budgets WHERE workspace_id = ? AND month = ?), 0) = ?
    ON CONFLICT (workspace_id, month) DO UPDATE SET overall_limit = excluded.overall_limit, revision = excluded.revision
    RETURNING overall_limit AS overallLimit, revision`)
    .bind(owner.workspaceId, month, overallLimit, revision, owner.workspaceId, owner.id, owner.workspaceId, month, revision)
    .first<MonthlyBudget>();
  if (saved) return saved;
  assertSameMembership(owner, await requireWorkspaceOwner(db, identity));
  throw new RequestError("conflict", 409);
}
