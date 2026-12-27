import { dateToday, isCalendarDate } from "../shared/calendar.ts";
import { canManageExpenses, isMonth, type Member } from "../shared/expenses.ts";
import { incomeNoteMaxLength, uncategorizedIncomeCategory, type Income, type IncomeCorrection, type IncomeDetails, type IncomeMutation, type IncomeDeletion } from "../shared/income.ts";
import { parseAmount, parseExchangeRate } from "../shared/money.ts";
import { RequestError } from "./request-error.ts";
import { requireReviewedRevision } from "./request-revision.ts";
import { assertSameMembership, requireActiveMembership, writerStillActive, type Membership } from "./workspace-memberships.ts";
import { asIncome, correctionValuesWithCurrentWalletName, incomeDetails, withUsdEquivalent, type IncomeRow } from "./transaction-sources.ts";
import { activeCategory, requireActiveCategory, retainedOrActiveCategory } from "./workspace-categories.ts";
import { submissionRecordId } from "./submission-record-ids.ts";
import { reviewIncomeWallets } from "./wallet-balances.ts";

const entries = `${incomeDetails} WHERE i.household_id = ?`;
const activeIncomeCategory = activeCategory("income");
const correctionIncomeCategory = retainedOrActiveCategory("income");

const reviewedIncomeTarget = `id = ? AND household_id = ? AND revision = ? AND ${writerStillActive}`;

function reviewedIncomeValues(id: string, actor: Membership, revision: number) {
  return [id, actor.workspaceId, revision, actor.workspaceId, actor.id];
}

function validateIncome(input: unknown, today: string, savedRate: string | null = null): Omit<Income, "id" | "recorder" | "usdEquivalent"> {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new RequestError("request");
  const { currency, receivedOn, amount, category, note, rate: submittedRate } = input as Record<string, unknown>;
  if (currency !== "USD" && currency !== "LBP") throw new RequestError("currency");
  if (!isCalendarDate(receivedOn) || receivedOn > today) throw new RequestError("income-date");
  const originalAmount = parseAmount(amount);
  if (originalAmount === null) throw new RequestError("amount");
  const rate = currency === "LBP" ? (submittedRate === undefined ? savedRate : parseExchangeRate(submittedRate)) : null;
  if (currency === "LBP" && rate === null) throw new RequestError("rate");
  if (typeof category !== "string" || !category || category === uncategorizedIncomeCategory) throw new RequestError("income-category");
  if (note != null && (typeof note !== "string" || note.trim().length > incomeNoteMaxLength)) {
    throw new RequestError("note");
  }
  return { category, currency, originalAmount, receivedOn, note: note?.trim() || null, rate };
}

function previousValuesOfCorrection(current: Income, next: ReturnType<typeof validateIncome>): IncomeCorrection["previousValues"] {
  const previous: IncomeCorrection["previousValues"] = {};
  if (current.originalAmount !== next.originalAmount || current.currency !== next.currency) {
    previous.original = { originalAmount: current.originalAmount, currency: current.currency };
  }
  if (current.rate !== next.rate) previous.rate = current.rate;
  if (current.category !== next.category) previous.category = current.category;
  if (current.receivedOn !== next.receivedOn) previous.receivedOn = current.receivedOn;
  if (current.note !== next.note) previous.note = current.note;
  if (current.wallet?.id !== next.wallet?.id || current.wallet?.includedInOpeningBalance !== next.wallet?.includedInOpeningBalance) previous.wallet = current.wallet ?? null;
  return previous;
}

export function workspaceIncome(db: D1Database, identity: string | null) {
  const requireMembership = () => requireActiveMembership(db, identity);
  async function requireWriter() {
    const actor = await requireMembership();
    if (!canManageExpenses(actor.role)) throw new RequestError("forbidden", 403);
    return actor;
  }

  async function getIncome(workspaceId: string, id: string) {
    const row = await db.prepare(`${entries} AND i.id = ?`).bind(workspaceId, id).first<IncomeRow>();
    if (!row) throw new RequestError("not-found", 404);
    return row;
  }

  async function rejectMutation(actor: Membership, category?: string): Promise<never> {
    const current = await requireWriter();
    assertSameMembership(actor, current);
    if (category !== undefined) await requireActiveCategory(db, actor.workspaceId, category, "income");
    throw new RequestError("conflict", 409);
  }

  return {
    async record(input: unknown, submissionId?: string): Promise<Income> {
      const actor = await requireWriter();
      const id = submissionId !== undefined ? await submissionRecordId("income", actor, submissionId) : crypto.randomUUID();
      const alreadySubmitted = () => db.prepare("SELECT 1 FROM income_submission_keys WHERE id = ?").bind(id).first();
      if (submissionId && await alreadySubmitted()) throw new RequestError("income-submission-used", 409);
      const now = new Date();
      const entry = validateIncome(input, dateToday(now));
      await requireActiveCategory(db, actor.workspaceId, entry.category, "income");
      const wallet = await reviewIncomeWallets(db, actor.workspaceId, input, undefined, entry);
      const insert = db.prepare(`INSERT INTO income (id, household_id, recorder_id, original_amount, currency, received_on, note, created_at, rate, category, wallet_id, included_in_opening_balance)
        SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE ${writerStillActive} AND ${activeIncomeCategory} AND ${wallet.guard}`)
        .bind(id, actor.workspaceId, actor.id, entry.originalAmount, entry.currency, entry.receivedOn, entry.note, now.toISOString(), entry.rate, entry.category,
          wallet.link?.id ?? null, Number(wallet.link?.includedInOpeningBalance ?? false), actor.workspaceId, actor.id, actor.workspaceId, entry.category, ...wallet.values);
      const result = submissionId ? await db.batch([insert, db.prepare("INSERT INTO income_submission_keys (id) SELECT id FROM income WHERE id = ?").bind(id)])
        .then(([created]) => created, async error => {
          if (await alreadySubmitted()) throw new RequestError("income-submission-used", 409);
          throw error;
        }) : await insert.run();
      if (result.meta.changes === 0) return rejectMutation(actor, entry.category);
      const { workspaceId, role, ...recorder } = actor;
      return withUsdEquivalent({ ...entry, id, recorder, ...(wallet.link && { wallet: wallet.link }) });
    },
    async lookupSubmission(submissionId: string): Promise<Income> {
      const actor = await requireMembership();
      return asIncome(await getIncome(actor.workspaceId, await submissionRecordId("income", actor, submissionId)));
    },
    async list(month: string): Promise<Income[]> {
      const actor = await requireMembership();
      if (!isMonth(month)) throw new RequestError("month");
      const { results } = await db.prepare(`${entries}
        AND i.received_on BETWEEN ? AND ?
        ORDER BY i.received_on DESC, i.created_at DESC, i.id DESC`)
        .bind(actor.workspaceId, `${month}-01`, `${month}-31`).all<IncomeRow>();
      return results.map(asIncome);
    },
    async lookup(id: string): Promise<IncomeDetails> {
      const actor = await requireMembership();
      const row = await getIncome(actor.workspaceId, id);
      const { results } = await db.prepare(`
        SELECT c.id AS correctionId, c.corrected_at AS correctedAt, ${correctionValuesWithCurrentWalletName} AS previousValues,
          m.id, m.name, m.name_ar AS nameAr
        FROM income_corrections c JOIN household_members m ON m.id = c.corrected_by
        WHERE c.income_id = ? AND c.revision <= ?
        ORDER BY c.revision DESC`).bind(actor.workspaceId, id, row.revision)
        .all<Member & { correctionId: string; correctedAt: string; previousValues: string }>();
      return { ...asIncome(row), revision: row.revision, corrections: results.map(({ correctionId, correctedAt, previousValues, ...correctedBy }) => ({
        id: correctionId, correctedAt, correctedBy, previousValues: JSON.parse(previousValues) as IncomeCorrection["previousValues"],
      })) };
    },
    async delete(id: string, input: unknown): Promise<IncomeDeletion> {
      const actor = await requireWriter();
      const row = await getIncome(actor.workspaceId, id);
      const revision = requireReviewedRevision(input, row.revision);
      const wallet = await reviewIncomeWallets(db, actor.workspaceId, input, asIncome(row));
      const deletion = db.prepare(`DELETE FROM income WHERE ${reviewedIncomeTarget} AND ${wallet.guard}`)
        .bind(...reviewedIncomeValues(id, actor, revision), ...wallet.values);
      const [result] = await db.batch([deletion, ...(wallet.restore ? [wallet.restore] : [])]);
      if (result.meta.changes === 0) await rejectMutation(actor);
      return { deleted: true, ...(wallet.restoredWallets.length && { restoredWallets: wallet.restoredWallets }) };
    },
    async correct(id: string, input: unknown): Promise<IncomeMutation> {
      const actor = await requireWriter();
      const row = await getIncome(actor.workspaceId, id);
      const revision = requireReviewedRevision(input, row.revision);
      const current = asIncome(row);
      const now = new Date();
      const next = validateIncome(input, dateToday(now), current.rate);
      const wallet = await reviewIncomeWallets(db, actor.workspaceId, input, current, next);
      next.wallet = wallet.link;
      const categoryChanged = current.category !== next.category;
      if (categoryChanged) await requireActiveCategory(db, actor.workspaceId, next.category, "income");
      const previous = previousValuesOfCorrection(current, next);
      const targetValues = [...reviewedIncomeValues(id, actor, revision), next.category, actor.workspaceId, next.category, ...wallet.values];
      if (Object.keys(previous).length === 0) {
        const unchanged = await db.prepare(`SELECT 1 FROM income WHERE ${reviewedIncomeTarget} AND ${correctionIncomeCategory} AND ${wallet.guard}`).bind(...targetValues).first();
        return unchanged ? current : rejectMutation(actor, categoryChanged ? next.category : undefined);
      }

      // The batch can update Income only if it appended a Correction for the reviewed revision.
      const correctionId = crypto.randomUUID();
      const [history] = await db.batch([
        db.prepare(`INSERT INTO income_corrections (id, income_id, revision, corrected_by, corrected_at, previous_values)
          SELECT ?, id, revision + 1, ?, ?, ? FROM income WHERE ${reviewedIncomeTarget} AND ${correctionIncomeCategory} AND ${wallet.guard}`)
          .bind(correctionId, actor.id, now.toISOString(), JSON.stringify(previous), ...targetValues),
        db.prepare(`UPDATE income SET original_amount = ?, currency = ?, received_on = ?, note = ?, rate = ?, category = ?, wallet_id = ?, included_in_opening_balance = ?, revision = revision + 1
          WHERE id = (SELECT income_id FROM income_corrections WHERE id = ?)`)
          .bind(next.originalAmount, next.currency, next.receivedOn, next.note, next.rate, next.category, wallet.link?.id ?? null, Number(wallet.link?.includedInOpeningBalance ?? false), correctionId),
        ...(wallet.restore ? [wallet.restore] : []),
      ]);
      if (history.meta.changes === 0) return rejectMutation(actor, categoryChanged ? next.category : undefined);
      return { ...withUsdEquivalent({ ...current, ...next }), ...(wallet.restoredWallets.length && { restoredWallets: wallet.restoredWallets }) };
    },
  };
}
