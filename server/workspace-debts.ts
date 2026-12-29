import { validateDebtInput, type Debt } from "../shared/debts.ts";
import { canManageExpenses } from "../shared/expenses.ts";
import { RequestError } from "./request-error.ts";
import { submissionRecordId } from "./submission-record-ids.ts";
import { activeWorkspaceMember, requireActiveMembership, writerStillActive } from "./workspace-memberships.ts";

type DebtRow = Omit<Debt, "remainingBalance" | "repayments">;
const fields = `debts.id, debts.other_party AS otherParty, debts.direction,
  debts.agreed_amount AS agreedAmount, debts.currency, debts.due_date AS dueDate`;

function toDebt(row: DebtRow): Debt {
  return { ...row, remainingBalance: row.agreedAmount, repayments: [] };
}

export async function listDebts(db: D1Database, identity: string | null): Promise<Debt[]> {
  const member = await requireActiveMembership(db, identity);
  // A Workspace row with a null Debt distinguishes an empty list from access revoked during the read.
  const { results } = await db.prepare(`SELECT ${fields}
    FROM workspaces workspace LEFT JOIN debts ON debts.workspace_id = workspace.id
    WHERE workspace.id = ? AND EXISTS (${activeWorkspaceMember})
    ORDER BY debts.direction, debts.created_at DESC, debts.id`)
    .bind(member.workspaceId, member.workspaceId, member.id).all<DebtRow | { id: null }>();
  if (!results.length) throw new RequestError("forbidden", 403);
  return results.flatMap(row => row.id === null ? [] : [toDebt(row)]);
}

export async function reviewDebtSubmission(db: D1Database, identity: string | null, submissionId: string): Promise<{ debt: Debt | null }> {
  const member = await requireActiveMembership(db, identity);
  if (!canManageExpenses(member.role)) throw new RequestError("forbidden", 403);
  const id = await submissionRecordId("debt", member, submissionId);
  const row = await db.prepare(`SELECT ${fields}
    FROM workspaces workspace LEFT JOIN debts ON debts.workspace_id = workspace.id AND debts.id = ?
    WHERE workspace.id = ? AND ${writerStillActive}`)
    .bind(id, member.workspaceId, member.workspaceId, member.id).first<DebtRow | { id: null }>();
  if (!row) throw new RequestError("forbidden", 403);
  return { debt: row.id === null ? null : toDebt(row) };
}

export async function recordDebt(db: D1Database, identity: string | null, input: unknown, submissionId?: string): Promise<Debt> {
  const member = await requireActiveMembership(db, identity);
  if (!canManageExpenses(member.role)) throw new RequestError("forbidden", 403);
  const parsed = validateDebtInput(input);
  if (parsed.error !== undefined) throw new RequestError(parsed.error);
  const { otherParty, direction, amount, currency, dueDate } = parsed.value;
  const id = submissionId === undefined ? crypto.randomUUID() : await submissionRecordId("debt", member, submissionId);
  const saved = await db.prepare(`INSERT INTO debts (id, workspace_id, other_party, direction, agreed_amount, currency, due_date, created_at)
    SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE ${writerStillActive}
    ON CONFLICT(id) DO NOTHING RETURNING ${fields}`)
    .bind(id, member.workspaceId, otherParty, direction, amount, currency, dueDate, new Date().toISOString(), member.workspaceId, member.id)
    .first<DebtRow>();
  if (saved) return toDebt(saved);

  const previous = await db.prepare(`SELECT ${fields} FROM debts WHERE workspace_id = ? AND id = ? AND ${writerStillActive}`)
    .bind(member.workspaceId, id, member.workspaceId, member.id).first<DebtRow>();
  if (!previous) throw new RequestError("forbidden", 403);
  if (previous.otherParty !== otherParty || previous.direction !== direction || previous.agreedAmount !== amount ||
    previous.currency !== currency || previous.dueDate !== dueDate) throw new RequestError("conflict", 409);
  return toDebt(previous);
}
