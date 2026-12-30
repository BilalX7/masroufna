import { validateDebtInput, validateDebtRepayment, type Debt, type DebtRepayment } from "../shared/debts.ts";
import { canManageExpenses } from "../shared/expenses.ts";
import { formatNativeMinorUnits, nativeMinorUnits } from "../shared/money.ts";
import { RequestError } from "./request-error.ts";
import { submissionRecordId } from "./submission-record-ids.ts";
import { activeWorkspaceMember, requireActiveMembership, writerStillActive, type Membership } from "./workspace-memberships.ts";

type DebtFields = Omit<Debt, "remainingBalance" | "repayments">;
type DebtRow = DebtFields & { repaymentHistory: string };
type RepaymentRow = Omit<DebtRepayment, "amount"> & { amountMinor: number };
const fields = `debts.id, debts.other_party AS otherParty, debts.direction,
  debts.agreed_amount AS agreedAmount, debts.currency, debts.due_date AS dueDate`;

function toDebt(row: DebtRow): Debt {
  const { repaymentHistory, ...entry } = row;
  const history = JSON.parse(repaymentHistory) as RepaymentRow[];
  let remaining = nativeMinorUnits(entry.agreedAmount);
  const repayments = history.map(({ id, amountMinor, repaidOn }) => {
    const amount = BigInt(amountMinor);
    remaining -= amount;
    return { id, amount: formatNativeMinorUnits(amount), repaidOn };
  });
  return { ...entry, remainingBalance: formatNativeMinorUnits(remaining), repayments };
}

async function readDebts(db: D1Database, member: Membership, { debtId, access = "member" }: {
  debtId?: string; access?: "member" | "writer";
} = {}): Promise<Debt[]> {
  // The left join distinguishes an empty result from Membership revoked during the same read.
  const { results } = await db.prepare(`SELECT ${fields},
      (SELECT json_group_array(json_object('id', id, 'amountMinor', amount_minor, 'repaidOn', repaid_on)
        ORDER BY repaid_on DESC, created_at DESC, id)
       FROM debt_repayments WHERE debt_id = debts.id) AS repaymentHistory
    FROM workspaces workspace LEFT JOIN debts ON debts.workspace_id = workspace.id ${debtId === undefined ? "" : "AND debts.id = ?"}
    WHERE workspace.id = ? AND ${access === "writer" ? writerStillActive : `EXISTS (${activeWorkspaceMember})`}
    ORDER BY debts.direction, debts.created_at DESC, debts.id`)
    .bind(...(debtId === undefined ? [] : [debtId]), member.workspaceId, member.workspaceId, member.id)
    .all<DebtRow | { id: null }>();
  if (!results.length) throw new RequestError("forbidden", 403);
  return results.flatMap(row => row.id === null ? [] : [toDebt(row)]);
}

async function requireDebtWriter(db: D1Database, identity: string | null) {
  const member = await requireActiveMembership(db, identity);
  if (!canManageExpenses(member.role)) throw new RequestError("forbidden", 403);
  return member;
}

export async function listDebts(db: D1Database, identity: string | null): Promise<Debt[]> {
  return readDebts(db, await requireActiveMembership(db, identity));
}

export async function reviewDebtSubmission(db: D1Database, identity: string | null, submissionId: string): Promise<{ debt: Debt | null }> {
  const member = await requireDebtWriter(db, identity);
  const id = await submissionRecordId("debt", member, submissionId);
  const [debt] = await readDebts(db, member, { debtId: id, access: "writer" });
  return { debt: debt ?? null };
}

export async function recordDebt(db: D1Database, identity: string | null, input: unknown, submissionId?: string): Promise<Debt> {
  const member = await requireDebtWriter(db, identity);
  const parsed = validateDebtInput(input);
  if (parsed.error !== undefined) throw new RequestError(parsed.error);
  const { otherParty, direction, amount, currency, dueDate } = parsed.value;
  const id = submissionId === undefined ? crypto.randomUUID() : await submissionRecordId("debt", member, submissionId);
  const saved = await db.prepare(`INSERT INTO debts (id, workspace_id, other_party, direction, agreed_amount, currency, due_date, created_at)
    SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE ${writerStillActive}
    ON CONFLICT(id) DO NOTHING RETURNING ${fields}`)
    .bind(id, member.workspaceId, otherParty, direction, amount, currency, dueDate, new Date().toISOString(), member.workspaceId, member.id)
    .first<DebtFields>();
  if (saved) return { ...saved, remainingBalance: saved.agreedAmount, repayments: [] };

  const [previous] = await readDebts(db, member, { debtId: id, access: "writer" });
  if (!previous) throw new RequestError("forbidden", 403);
  if (previous.otherParty !== otherParty || previous.direction !== direction || previous.agreedAmount !== amount ||
    previous.currency !== currency || previous.dueDate !== dueDate) throw new RequestError("conflict", 409);
  return previous;
}

async function requireDebtForRepayment(db: D1Database, member: Membership, debtId: string): Promise<Debt> {
  const [debt] = await readDebts(db, member, { debtId, access: "writer" });
  if (!debt) throw new RequestError("not-found", 404);
  return debt;
}

export async function reviewDebtRepayment(db: D1Database, identity: string | null, debtId: string, submissionId: string) {
  const member = await requireDebtWriter(db, identity);
  const repaymentId = await submissionRecordId("debt-repayment", member, submissionId);
  const debt = await requireDebtForRepayment(db, member, debtId);
  return { debt, repayment: debt.repayments.find(repayment => repayment.id === repaymentId) ?? null };
}

export async function recordDebtRepayment(db: D1Database, identity: string | null, debtId: string, input: unknown, submissionId?: string): Promise<Debt> {
  const member = await requireDebtWriter(db, identity);
  const parsed = validateDebtRepayment(input);
  if (parsed.error !== undefined) throw new RequestError(parsed.error);
  const { amount, repaidOn } = parsed.value;
  const id = submissionId === undefined ? crypto.randomUUID() : await submissionRecordId("debt-repayment", member, submissionId);
  const debt = await requireDebtForRepayment(db, member, debtId);
  // Amounts have at most 12 whole digits and two fractional digits, so minor units bind as exact integers.
  // Evaluate the repayment sum inside the insertion so concurrent saves cannot both spend the same balance.
  await db.prepare(`INSERT INTO debt_repayments (id, debt_id, amount_minor, repaid_on, recorder_id, created_at)
    SELECT ?, debts.id, ?, ?, ?, ?
    FROM debts
    WHERE debts.id = ? AND workspace_id = ? AND agreed_amount = ? AND direction = ? AND currency = ?
      AND ${writerStillActive}
      AND ? <= ? - COALESCE((SELECT SUM(amount_minor) FROM debt_repayments WHERE debt_id = debts.id), 0)
    ON CONFLICT(id) DO NOTHING`)
    .bind(id, Number(nativeMinorUnits(amount)), repaidOn, member.id, new Date().toISOString(), debtId, member.workspaceId,
      debt.agreedAmount, debt.direction, debt.currency, member.workspaceId, member.id,
      Number(nativeMinorUnits(amount)), Number(nativeMinorUnits(debt.agreedAmount))).run();

  const current = await requireDebtForRepayment(db, member, debtId);
  const saved = current.repayments.find(repayment => repayment.id === id);
  if (saved) {
    if (saved.amount !== amount || saved.repaidOn !== repaidOn) throw new RequestError("conflict", 409);
    return current;
  }
  if (nativeMinorUnits(amount) > nativeMinorUnits(current.remainingBalance)) throw new RequestError("debt-repayment-over-balance", 409);
  throw new RequestError("conflict", 409);
}
