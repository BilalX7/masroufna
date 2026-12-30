import { debtDeletionReview, exceedsDebtRepaymentLimit, validateDebtInput, validateDebtRepayment, type Debt, type DebtCorrection, type DebtInput, type DebtPreviousValues, type DebtRepayment, type OpenDebtCount, type RepaymentPreviousValues } from "../shared/debts.ts";
import { canManageExpenses } from "../shared/expenses.ts";
import { formatNativeMinorUnits, nativeMinorUnits } from "../shared/money.ts";
import { requireReviewedRevision } from "./request-revision.ts";
import { RequestError } from "./request-error.ts";
import { submissionRecordId } from "./submission-record-ids.ts";
import { activeWorkspaceMember, requireActiveMembership, writerStillActive, type Membership } from "./workspace-memberships.ts";

type DebtFields = Omit<Debt, "remainingBalance" | "repayments" | "corrections">;
type DebtRow = DebtFields & { repaymentHistory: string; correctionHistory: string; correctionSaved: number };
type DebtRead = { debtId?: string; access?: "member" | "writer"; correctionKey?: string };
type RepaymentRow = Omit<DebtRepayment, "amount" | "corrections"> & { amountMinor: number };
type CorrectionRow = Omit<DebtCorrection<unknown>, "previousValues"> & { repaymentId: string | null; previousValues: string };


const fields = `debts.id, debts.other_party AS otherParty, debts.direction,
  debts.agreed_amount AS agreedAmount, debts.currency, debts.due_date AS dueDate, debts.revision`;

function toDebt(row: DebtRow): Debt {
  const { repaymentHistory, correctionHistory, correctionSaved: _correctionSaved, ...entry } = row;
  const corrections: Debt["corrections"] = [];
  const repaymentCorrections = new Map<string, DebtRepayment["corrections"]>();
  for (const { repaymentId, previousValues, ...correction } of JSON.parse(correctionHistory) as CorrectionRow[]) {
    if (repaymentId === null) {
      corrections.push({ ...correction, previousValues: JSON.parse(previousValues) as DebtPreviousValues });
    } else {
      const entries = repaymentCorrections.get(repaymentId) ?? [];
      entries.push({ ...correction, previousValues: JSON.parse(previousValues) as RepaymentPreviousValues });
      repaymentCorrections.set(repaymentId, entries);
    }
  }
  const history = JSON.parse(repaymentHistory) as RepaymentRow[];
  let remaining = nativeMinorUnits(entry.agreedAmount);
  const repayments = history.map(({ id, amountMinor, repaidOn, revision }) => {
    const amount = BigInt(amountMinor);
    remaining -= amount;
    return { id, amount: formatNativeMinorUnits(amount), repaidOn, revision, corrections: repaymentCorrections.get(id) ?? [] };
  });
  return { ...entry, remainingBalance: formatNativeMinorUnits(remaining), repayments, corrections };
}

function debtRowsStatement(db: D1Database, member: Membership, { debtId, access = "member", correctionKey }: DebtRead = {}) {
  // The left join distinguishes an empty result from Membership revoked during the same read.
  return db.prepare(`SELECT ${fields},
      (SELECT json_group_array(json_object('id', id, 'amountMinor', amount_minor, 'repaidOn', repaid_on, 'revision', revision)
        ORDER BY repaid_on DESC, created_at DESC, id)
       FROM debt_repayments WHERE debt_id = debts.id) AS repaymentHistory,
      (SELECT json_group_array(json_object('id', c.id, 'repaymentId', c.repayment_id, 'correctedAt', c.corrected_at,
        'correctedBy', json_object('id', m.id, 'name', m.name, 'nameAr', m.name_ar), 'previousValues', c.previous_values)
        ORDER BY c.revision DESC, c.id)
       FROM debt_corrections c JOIN household_members m ON m.id = c.corrected_by WHERE c.debt_id = debts.id) AS correctionHistory,
      EXISTS (SELECT 1 FROM debt_corrections WHERE debt_id = debts.id AND submission_key = ?) AS correctionSaved
    FROM workspaces workspace LEFT JOIN debts ON debts.workspace_id = workspace.id ${debtId === undefined ? "" : "AND debts.id = ?"}
    WHERE workspace.id = ? AND ${access === "writer" ? writerStillActive : `EXISTS (${activeWorkspaceMember})`}
    ORDER BY debts.direction, debts.created_at DESC, debts.id`)
    .bind(correctionKey ?? null, ...(debtId === undefined ? [] : [debtId]), member.workspaceId, member.workspaceId, member.id);
}

async function readDebtRows(db: D1Database, member: Membership, options?: DebtRead): Promise<DebtRow[]> {
  const { results } = await debtRowsStatement(db, member, options).all<DebtRow | { id: null }>();
  if (!results.length) throw new RequestError("forbidden", 403);
  return results.filter((row): row is DebtRow => row.id !== null);
}

async function readDebts(db: D1Database, member: Membership, options?: DebtRead): Promise<Debt[]> {
  return (await readDebtRows(db, member, options)).map(toDebt);
}

async function requireDebtWriter(db: D1Database, identity: string | null) {
  const member = await requireActiveMembership(db, identity);
  if (!canManageExpenses(member.role)) throw new RequestError("forbidden", 403);
  return member;
}

export async function readOpenDebtCount(db: D1Database, identity: string | null): Promise<OpenDebtCount> {
  const member = await requireActiveMembership(db, identity);
  // Use the same exact minor units as the Debt balance without fetching the repayment or Correction histories.
  const { results } = await db.prepare(`SELECT debts.agreed_amount AS agreedAmount, ${repaymentTotal} AS repaidMinor
    FROM workspaces workspace LEFT JOIN debts ON debts.workspace_id = workspace.id
    WHERE workspace.id = ? AND EXISTS (${activeWorkspaceMember})`)
    .bind(member.workspaceId, member.workspaceId, member.id)
    .all<{ agreedAmount: string | null; repaidMinor: number }>();
  if (!results.length) throw new RequestError("forbidden", 403);
  const count = results.filter(({ agreedAmount, repaidMinor }) =>
    agreedAmount !== null && nativeMinorUnits(agreedAmount) > BigInt(repaidMinor)).length;
  return { workspaceId: member.workspaceId, count };
}

export async function listDebts(db: D1Database, identity: string | null): Promise<Debt[]> {
  return readDebts(db, await requireActiveMembership(db, identity));
}

export async function reviewDebtSubmission(db: D1Database, identity: string | null, submissionId: string): Promise<{ debt: Debt | null }> {
  const member = await requireDebtWriter(db, identity);
  const id = await submissionRecordId("debt", member, submissionId);
  const [debt] = await readDebts(db, member, { debtId: id, access: "writer" });
  if (!debt && await wasDebtRecordDeleted(db, id)) throw new RequestError("debt-submission-deleted", 410);
  return { debt: debt ?? null };
}

const neverDeleted = "NOT EXISTS (SELECT 1 FROM deleted_debt_record_ids WHERE id = ?)";

async function wasDebtRecordDeleted(db: D1Database, id: string) {
  return Boolean(await db.prepare("SELECT 1 FROM deleted_debt_record_ids WHERE id = ?").bind(id).first());
}

export async function recordDebt(db: D1Database, identity: string | null, input: unknown, submissionId?: string): Promise<Debt> {
  const member = await requireDebtWriter(db, identity);
  const parsed = validateDebtInput(input);
  if (parsed.error !== undefined) throw new RequestError(parsed.error);
  const { otherParty, direction, amount, currency, dueDate } = parsed.value;
  const id = submissionId === undefined ? crypto.randomUUID() : await submissionRecordId("debt", member, submissionId);
  const saved = await db.prepare(`INSERT INTO debts (id, workspace_id, other_party, direction, agreed_amount, currency, due_date, created_at)
    SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE ${writerStillActive} AND ${neverDeleted}
    ON CONFLICT(id) DO NOTHING RETURNING ${fields}`)
    .bind(id, member.workspaceId, otherParty, direction, amount, currency, dueDate, new Date().toISOString(), member.workspaceId, member.id, id)
    .first<DebtFields>();
  if (saved) return { ...saved, remainingBalance: saved.agreedAmount, repayments: [], corrections: [] };

  const [previous] = await readDebts(db, member, { debtId: id, access: "writer" });
  if (!previous) {
    if (await wasDebtRecordDeleted(db, id)) throw new RequestError("conflict", 409);
    throw new RequestError("forbidden", 403);
  }
  if (previous.otherParty !== otherParty || previous.direction !== direction || previous.agreedAmount !== amount ||
    previous.currency !== currency || previous.dueDate !== dueDate) throw new RequestError("conflict", 409);
  return previous;
}

async function requireDebt(db: D1Database, member: Membership, debtId: string, access: "member" | "writer"): Promise<Debt> {
  const [debt] = await readDebts(db, member, { debtId, access });
  if (!debt) throw new RequestError("not-found", 404);
  return debt;
}

export async function reviewDebtRepayment(db: D1Database, identity: string | null, debtId: string, submissionId: string) {
  const member = await requireDebtWriter(db, identity);
  const repaymentId = await submissionRecordId("debt-repayment", member, submissionId);
  const debt = await requireDebt(db, member, debtId, "writer");
  const repayment = debt.repayments.find(entry => entry.id === repaymentId) ?? null;
  if (!repayment && await wasDebtRecordDeleted(db, repaymentId)) throw new RequestError("debt-submission-deleted", 410);
  return { debt, repayment };
}

function matchesRepaymentTerms(debt: Debt, input: unknown) {
  if (!input || typeof input !== "object") return true;
  return (!("currency" in input) || input.currency === debt.currency)
    && (!("direction" in input) || input.direction === debt.direction);
}

export async function recordDebtRepayment(db: D1Database, identity: string | null, debtId: string, input: unknown, submissionId?: string): Promise<Debt> {
  const member = await requireDebtWriter(db, identity);
  const parsed = validateDebtRepayment(input);
  if (parsed.error !== undefined) throw new RequestError(parsed.error);
  const { amount, repaidOn } = parsed.value;
  const id = submissionId === undefined ? crypto.randomUUID() : await submissionRecordId("debt-repayment", member, submissionId);
  const debt = await requireDebt(db, member, debtId, "writer");
  if (!matchesRepaymentTerms(debt, input)) throw new RequestError("conflict", 409);
  // Amounts have at most 12 whole digits and two fractional digits, so minor units bind as exact integers.
  // Evaluate the repayment sum inside the insertion so concurrent saves cannot both spend the same balance.
  await db.prepare(`INSERT INTO debt_repayments (id, debt_id, amount_minor, repaid_on, recorder_id, created_at)
    SELECT ?, debts.id, ?, ?, ?, ?
    FROM debts
    WHERE debts.id = ? AND workspace_id = ? AND agreed_amount = ? AND direction = ? AND currency = ?
      AND ${writerStillActive}
      AND ${neverDeleted} AND ? <= ? - COALESCE((SELECT SUM(amount_minor) FROM debt_repayments WHERE debt_id = debts.id), 0)
    ON CONFLICT(id) DO NOTHING`)
    .bind(id, Number(nativeMinorUnits(amount)), repaidOn, member.id, new Date().toISOString(), debtId, member.workspaceId,
      debt.agreedAmount, debt.direction, debt.currency, member.workspaceId, member.id,
      id, Number(nativeMinorUnits(amount)), Number(nativeMinorUnits(debt.agreedAmount))).run();

  const current = await requireDebt(db, member, debtId, "writer");
  const saved = current.repayments.find(repayment => repayment.id === id);
  if (saved) {
    if (saved.amount !== amount || saved.repaidOn !== repaidOn) throw new RequestError("conflict", 409);
    return current;
  }

  if (await wasDebtRecordDeleted(db, id)) throw new RequestError("conflict", 409);
  if (exceedsDebtRepaymentLimit(amount, current)) throw new RequestError("debt-repayment-over-balance", 409);
  throw new RequestError("conflict", 409);
}

export async function readDebt(db: D1Database, identity: string | null, debtId: string) {
  return requireDebt(db, await requireActiveMembership(db, identity), debtId, "member");
}

export async function reviewDebtCorrection(db: D1Database, identity: string | null, debtId: string, submissionId: string) {
  const member = await requireDebtWriter(db, identity);
  const key = await submissionRecordId("debt-correction", member, submissionId);
  // Read the receipt with the same snapshot as the Debt so a late save cannot look like a conflicting edit.
  const [row] = await readDebtRows(db, member, { debtId, access: "writer", correctionKey: key });
  if (!row) throw new RequestError("not-found", 404);
  return { debt: toDebt(row), saved: Boolean(row.correctionSaved) };
}

const repaymentTotal = "COALESCE((SELECT SUM(amount_minor) FROM debt_repayments WHERE debt_id = debts.id), 0)";
const correctionColumns = "id, debt_id, repayment_id, revision, corrected_by, corrected_at, previous_values, submission_key";
const unusedCorrectionKey = "NOT EXISTS (SELECT 1 FROM debt_corrections WHERE submission_key = ?)";

function previousDebtValues(debt: Debt, next: DebtInput): DebtPreviousValues {
  const previous: DebtPreviousValues = {};
  if (next.otherParty !== debt.otherParty) previous.otherParty = debt.otherParty;
  if (next.direction !== debt.direction) previous.direction = debt.direction;
  if (next.currency !== debt.currency || next.amount !== debt.agreedAmount) previous.original = { amount: debt.agreedAmount, currency: debt.currency };
  if (next.dueDate !== debt.dueDate) previous.dueDate = debt.dueDate;
  return previous;
}

function checkDebtCorrection(debt: Debt, next: DebtInput) {
  if (debt.repayments.length && (next.direction !== debt.direction || next.currency !== debt.currency)) {
    throw new RequestError("debt-repayment-terms-locked", 409);
  }
  const repaid = nativeMinorUnits(debt.agreedAmount) - nativeMinorUnits(debt.remainingBalance);
  if (nativeMinorUnits(next.amount) < repaid) throw new RequestError("debt-correction-below-repaid", 409);
}

export async function correctDebt(db: D1Database, identity: string | null, debtId: string, input: unknown, submissionId?: string) {
  const member = await requireDebtWriter(db, identity);
  const parsed = validateDebtInput(input);
  if (parsed.error !== undefined) throw new RequestError(parsed.error);
  const next = parsed.value;
  const debt = await requireDebt(db, member, debtId, "writer");
  const revision = requireReviewedRevision(input, debt.revision);
  checkDebtCorrection(debt, next);
  const previous = previousDebtValues(debt, next);
  if (!Object.keys(previous).length) return debt;

  const id = crypto.randomUUID();
  const key = submissionId === undefined ? null : await submissionRecordId("debt-correction", member, submissionId);
  // The same statement checks the reviewed revision, current terms and repayment total before the batch can apply the Correction.
  const [history] = await db.batch([
    db.prepare(`INSERT INTO debt_corrections (${correctionColumns})
      SELECT ?, debts.id, NULL, debts.revision + 1, ?, ?, ?, ? FROM debts
      WHERE debts.id = ? AND debts.workspace_id = ? AND debts.revision = ? AND ${writerStillActive}
        AND ${unusedCorrectionKey} AND ? >= ${repaymentTotal}
        AND ((debts.direction = ? AND debts.currency = ?) OR NOT EXISTS (SELECT 1 FROM debt_repayments WHERE debt_id = debts.id))`)
      .bind(id, member.id, new Date().toISOString(), JSON.stringify(previous), key, debtId, member.workspaceId, revision, member.workspaceId, member.id,
        key, Number(nativeMinorUnits(next.amount)), next.direction, next.currency),
    db.prepare(`UPDATE debts SET other_party = ?, direction = ?, agreed_amount = ?, currency = ?, due_date = ?, revision = revision + 1
      WHERE id = (SELECT debt_id FROM debt_corrections WHERE id = ?)`)
      .bind(next.otherParty, next.direction, next.amount, next.currency, next.dueDate, id),
  ]);
  const current = await requireDebt(db, member, debtId, "writer");
  if (history.meta.changes) return current;
  requireReviewedRevision(input, current.revision);
  checkDebtCorrection(current, next);
  throw new RequestError("conflict", 409);
}

function repaymentInDebt(debt: Debt, repaymentId: string) {
  const repayment = debt.repayments.find(entry => entry.id === repaymentId);
  if (!repayment) throw new RequestError("not-found", 404);
  return repayment;
}

function checkRepaymentCorrection(debt: Debt, repayment: DebtRepayment, amount: string) {
  if (exceedsDebtRepaymentLimit(amount, debt, repayment)) {
    throw new RequestError("debt-repayment-over-balance", 409);
  }
}

export async function correctDebtRepayment(db: D1Database, identity: string | null, debtId: string, repaymentId: string, input: unknown, submissionId?: string) {
  const member = await requireDebtWriter(db, identity);
  const parsed = validateDebtRepayment(input);
  if (parsed.error !== undefined) throw new RequestError(parsed.error);
  const { amount, repaidOn } = parsed.value;
  const debt = await requireDebt(db, member, debtId, "writer");
  const repayment = repaymentInDebt(debt, repaymentId);
  if (!matchesRepaymentTerms(debt, input)) throw new RequestError("debt-repayment-terms-locked", 409);
  const revision = requireReviewedRevision(input, repayment.revision);
  checkRepaymentCorrection(debt, repayment, amount);

  const previous: RepaymentPreviousValues = {};
  if (amount !== repayment.amount) previous.original = { amount: repayment.amount, currency: debt.currency };
  if (repaidOn !== repayment.repaidOn) previous.repaidOn = repayment.repaidOn;
  if (!Object.keys(previous).length) return debt;
  const id = crypto.randomUUID();
  const key = submissionId === undefined ? null : await submissionRecordId("debt-correction", member, submissionId);
  const amountMinor = Number(nativeMinorUnits(amount));
  const [history] = await db.batch([
    db.prepare(`INSERT INTO debt_corrections (${correctionColumns})
      SELECT ?, debts.id, repayment.id, repayment.revision + 1, ?, ?, ?, ?
      FROM debt_repayments repayment JOIN debts ON debts.id = repayment.debt_id
      WHERE debts.id = ? AND debts.workspace_id = ? AND repayment.id = ? AND repayment.revision = ?
        AND debts.agreed_amount = ? AND ${writerStillActive}
        AND ${unusedCorrectionKey} AND ? <= ? - ${repaymentTotal} + repayment.amount_minor`)
      .bind(id, member.id, new Date().toISOString(), JSON.stringify(previous), key, debtId, member.workspaceId, repaymentId, revision,
        debt.agreedAmount, member.workspaceId, member.id, key, amountMinor, Number(nativeMinorUnits(debt.agreedAmount))),
    db.prepare(`UPDATE debt_repayments SET amount_minor = ?, repaid_on = ?, revision = revision + 1
      WHERE id = (SELECT repayment_id FROM debt_corrections WHERE id = ?)`).bind(amountMinor, repaidOn, id),
  ]);
  const current = await requireDebt(db, member, debtId, "writer");
  if (history.meta.changes) return current;
  const latest = repaymentInDebt(current, repaymentId);
  requireReviewedRevision(input, latest.revision);
  checkRepaymentCorrection(current, latest, amount);
  throw new RequestError("conflict", 409);
}

export async function deleteDebt(db: D1Database, identity: string | null, debtId: string, input: unknown) {
  const member = await requireDebtWriter(db, identity);
  const debt = await requireDebt(db, member, debtId, "writer");
  const revision = requireReviewedRevision(input, debt.revision);
  const snapshot = input && typeof input === "object" && "repaymentSnapshot" in input ? input.repaymentSnapshot : undefined;
  if (typeof snapshot !== "string") throw new RequestError("request");
  if (snapshot !== debtDeletionReview(debt).repaymentSnapshot) throw new RequestError("conflict", 409);

  // Match both the reviewed Debt and the exact collection of repayments that will be removed.
  // The deletion triggers run in the same statement and roll back with it.
  const result = await db.prepare(`DELETE FROM debts
    WHERE id = ? AND workspace_id = ? AND revision = ? AND ${writerStillActive}
      AND ? = (SELECT json_group_array(json_array(id, revision) ORDER BY id) FROM debt_repayments WHERE debt_id = debts.id)`)
    .bind(debtId, member.workspaceId, revision, member.workspaceId, member.id, snapshot).run();
  if (!result.meta.changes) {
    await requireDebt(db, member, debtId, "writer");
    throw new RequestError("conflict", 409);
  }
  return { deleted: true as const };
}

export async function deleteDebtRepayment(db: D1Database, identity: string | null, debtId: string, repaymentId: string, input: unknown) {
  const member = await requireDebtWriter(db, identity);
  const debt = await requireDebt(db, member, debtId, "writer");
  const repayment = repaymentInDebt(debt, repaymentId);
  const revision = requireReviewedRevision(input, repayment.revision);
  const reviewedDebt = input && typeof input === "object" && "debtRevision" in input ? input.debtRevision : undefined;
  const debtRevision = requireReviewedRevision({ revision: reviewedDebt }, debt.revision);
  const deletion = db.prepare(`DELETE FROM debt_repayments
    WHERE id = ? AND debt_id = ? AND revision = ?
      AND EXISTS (SELECT 1 FROM debts WHERE id = debt_repayments.debt_id AND workspace_id = ? AND revision = ?)
      AND ${writerStillActive}`)
    .bind(repaymentId, debtId, revision, member.workspaceId, debtRevision, member.workspaceId, member.id);
  // Return the updated balance from the same batch, so a failed read rolls back the deletion.
  const [result, read] = await db.batch<DebtRow | { id: null }>([
    deletion, debtRowsStatement(db, member, { debtId, access: "writer" }),
  ]);
  const [row] = read.results;
  if (!row) throw new RequestError("forbidden", 403);
  if (row.id === null) throw new RequestError("not-found", 404);
  const current = toDebt(row);
  if (!result.meta.changes) {
    repaymentInDebt(current, repaymentId);
    throw new RequestError("conflict", 409);
  }
  return { deleted: true as const, debt: current };
}
