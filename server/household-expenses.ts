import { canManageExpenses, expenseNoteMaxLength, isMonth, type Category, type Correction, type Currency, type Expense, type ExpenseDetails, type ExpenseHistoryFilters, type ExpenseHistoryPage, type ExpenseMutation, type Member, type MonthReview } from "../shared/expenses.ts";
import { compareAmounts, parseAmount, parseExchangeRate, sumPayments } from "../shared/money.ts";
import { RequestError as ExpenseError } from "./request-error.ts";
import { requireReviewedRevision } from "./request-revision.ts";
import { activeWorkspaceMember, assertSameMembership, requireActiveMembership, writerStillActive, type Membership } from "./workspace-memberships.ts";
import { dateToday, isCalendarDate } from "../shared/calendar.ts";
import { asExpense, expenseDetails, type ExpenseRow } from "./transaction-sources.ts";
import { workspaceTransactions } from "./workspace-transactions.ts";
import { activeCategory, requireActiveCategory, retainedOrActiveCategory } from "./workspace-categories.ts";
import { submissionRecordId } from "./submission-record-ids.ts";
import { reviewMovementWallets } from "./wallet-balances.ts";
import type { WalletLink } from "../shared/wallets.ts";

const activeExpenseCategory = activeCategory("expense");

const expenseById = `${expenseDetails} WHERE e.household_id = ? AND e.id = ?`;
const expenseOrder = "ORDER BY p.paid_on DESC, e.created_at DESC, e.id DESC";

function validateExpense(input: unknown, current?: Expense) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new ExpenseError("request");
  const data = input as Record<string, unknown>;
  const { category, currency, paidOn, payerId } = data;
  if (typeof category !== "string" || !category) throw new ExpenseError("category");
  if (currency !== "USD" && currency !== "LBP") throw new ExpenseError("currency");
  if (!isCalendarDate(paidOn)) throw new ExpenseError("payment-date");
  if (paidOn > dateToday() && (!current || current.payment.paidOn !== paidOn || current.payment.currency !== currency || data.walletId !== undefined)) throw new ExpenseError("payment-date");
  if (typeof payerId !== "string" || !payerId) throw new ExpenseError("payer");
  const amount = parseAmount(data.amount);
  if (amount === null) throw new ExpenseError("amount");
  const rate = currency === "LBP" ? parseExchangeRate(data.rate) : null;
  if (currency === "LBP" && rate === null) throw new ExpenseError("rate");
  // The current form omits Billing Months. Preserve saved ranges when a Correction omits both fields.
  const hasBillingMonths = "billingFrom" in data || "billingThrough" in data;
  const legacyFrom = data.billingFrom === "" ? null : data.billingFrom ?? null;
  const legacyThrough = data.billingThrough === "" || data.billingThrough === undefined ? legacyFrom : data.billingThrough;
  const from = hasBillingMonths ? legacyFrom : current?.billingMonths?.from ?? null;
  const through = hasBillingMonths ? legacyThrough : current?.billingMonths?.through ?? null;
  if ((from !== null || through !== null) && (!isMonth(from) || !isMonth(through) || through < from)) {
    throw new ExpenseError("billing-months");
  }
  const noteText = data.note === undefined ? current?.note ?? null : data.note;
  if (noteText !== null && (typeof noteText !== "string" || noteText.trim().length > expenseNoteMaxLength)) {
    throw new ExpenseError("note");
  }
  const note = noteText?.trim() || null;
  return { category, currency: currency as Currency, paidOn, payerId, amount, rate, billingFrom: from as string | null, billingThrough: through as string | null, note };
}

function previousValuesOfCorrection(current: Expense, next: ReturnType<typeof validateExpense>, wallet?: WalletLink): Correction["previousValues"] {
  const { payment, billingMonths } = current;
  const previous: Correction["previousValues"] = {};
  if (current.category !== next.category) previous.category = current.category;
  if (current.note !== next.note) previous.note = current.note;
  if (payment.paidOn !== next.paidOn) previous.paidOn = payment.paidOn;
  if (payment.payer.id !== next.payerId) previous.payer = payment.payer;
  if (payment.originalAmount !== next.amount || payment.currency !== next.currency) {
    previous.original = { amount: payment.originalAmount, currency: payment.currency };
  }
  if (payment.rate !== next.rate) previous.rate = payment.rate;
  if (payment.wallet?.id !== wallet?.id || payment.wallet?.includedInOpeningBalance !== wallet?.includedInOpeningBalance) previous.wallet = payment.wallet ?? null;
  if ((billingMonths?.from ?? null) !== next.billingFrom || (billingMonths?.through ?? null) !== next.billingThrough) {
    previous.billingMonths = billingMonths;
  }
  return previous;
}

const payerStillActive = `EXISTS (${activeWorkspaceMember})`;

const paymentImpact = (expense: Expense) => expense.voided ? undefined : {
  wallet: expense.payment.wallet, currency: expense.payment.currency, effectiveDate: expense.payment.paidOn,
  signedAmount: `-${expense.payment.originalAmount}`,
};
const nextImpact = (expense: ReturnType<typeof validateExpense>) => ({
  currency: expense.currency, effectiveDate: expense.paidOn, signedAmount: `-${expense.amount}`,
});


export function householdExpenses(db: D1Database, verifiedIdentity: string | null) {
  const requireMembership = () => requireActiveMembership(db, verifiedIdentity);

  async function requireWriter() {
    const membership = await requireMembership();
    if (!canManageExpenses(membership.role)) throw new ExpenseError("forbidden", 403);
    return membership;
  }

  async function getExpense(workspaceId: string, id: string): Promise<Expense> {
    const result = await db.prepare(expenseById).bind(workspaceId, id).first<ExpenseRow>();
    if (!result) throw new ExpenseError("not-found", 404);
    return asExpense(result);
  }

  async function requirePayer(workspaceId: string, id: string) {
    const payer = await db.prepare(activeWorkspaceMember).bind(workspaceId, id).first();
    if (!payer) throw new ExpenseError("payer");
  }

  async function explainRejectedWrite(actor: Membership, payerId?: string, category?: Category): Promise<never> {
    const current = await requireWriter();
    assertSameMembership(actor, current);
    if (payerId !== undefined) await requirePayer(actor.workspaceId, payerId);
    if (category !== undefined) await requireActiveCategory(db, actor.workspaceId, category, "expense");
    throw new ExpenseError("conflict", 409);
  }

  return {
    requireWriter,
    async record(input: unknown, submissionId?: string) {
      const actor = await requireWriter();
      // Repeated delivery of the same submission cannot insert another Expense or Payment.
      const expenseId = submissionId !== undefined ? await submissionRecordId("expense", actor, submissionId) : crypto.randomUUID();
      const alreadySubmitted = () => db.prepare("SELECT 1 FROM expense_submission_keys WHERE id = ?").bind(expenseId).first();
      if (submissionId && await alreadySubmitted()) throw new ExpenseError("expense-submission-used", 409);
      const expense = validateExpense(input);
      await requireActiveCategory(db, actor.workspaceId, expense.category, "expense");
      await requirePayer(actor.workspaceId, expense.payerId);
      const wallet = await reviewMovementWallets(db, actor.workspaceId, input, undefined, nextImpact(expense));
      // Check active access in the same batch as the write, including any new Payer.
      const [created] = await db.batch([
        db.prepare(`INSERT INTO expenses (id, household_id, category, recorder_id, billing_from, billing_through, note, created_at)
          SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE ${writerStillActive} AND ${payerStillActive} AND ${activeExpenseCategory} AND ${wallet.guard}`)
          .bind(expenseId, actor.workspaceId, expense.category, actor.id, expense.billingFrom, expense.billingThrough,
            expense.note, new Date().toISOString(), actor.workspaceId, actor.id, actor.workspaceId, expense.payerId, actor.workspaceId, expense.category, ...wallet.values),
        db.prepare(`INSERT INTO payments (id, expense_id, payer_id, paid_on, original_amount, currency, rate, wallet_id, included_in_opening_balance)
          SELECT ?, id, ?, ?, ?, ?, ?, ?, ? FROM expenses WHERE id = ?`)
          .bind(crypto.randomUUID(), expense.payerId, expense.paidOn, expense.amount, expense.currency, expense.rate, wallet.link?.id ?? null, Number(wallet.link?.includedInOpeningBalance ?? false), expenseId),
        // Retain only the opaque submission key after deletion, so an old delivery cannot recreate the Expense.
        ...(submissionId ? [db.prepare("INSERT INTO expense_submission_keys (id) SELECT id FROM expenses WHERE id = ?").bind(expenseId)] : []),
      ]).catch(async error => {
        if (submissionId && await alreadySubmitted()) throw new ExpenseError("expense-submission-used", 409);
        throw error;
      });
      if (created.meta.changes === 0) return explainRejectedWrite(actor, expense.payerId, expense.category);
      return getExpense(actor.workspaceId, expenseId);
    },

    async lookupSubmission(submissionId: string): Promise<Expense> {
      const actor = await requireMembership();
      return getExpense(actor.workspaceId, await submissionRecordId("expense", actor, submissionId));
    },
    async lookup(id: string): Promise<ExpenseDetails> {
      const actor = await requireMembership();
      const expense = await getExpense(actor.workspaceId, id);
      const { results } = await db.prepare(`
        SELECT c.id AS correctionId, c.corrected_at AS correctedAt, c.previous_values AS previousValues,
          m.id, m.name, m.name_ar AS nameAr
        FROM expense_corrections c JOIN household_members m ON m.id = c.corrected_by
        WHERE c.expense_id = ? AND c.revision <= ?
        ORDER BY c.revision DESC`).bind(id, expense.revision)
        .all<Member & { correctionId: string; correctedAt: string; previousValues: string }>();
      return { ...expense, corrections: results.map(({ correctionId, correctedAt, previousValues, ...correctedBy }) => ({
        id: correctionId, correctedAt, correctedBy, previousValues: JSON.parse(previousValues) as Correction["previousValues"],
      })) };
    },
    async correct(id: string, input: unknown): Promise<ExpenseMutation> {
      const actor = await requireWriter();
      const current = await getExpense(actor.workspaceId, id);
      const next = validateExpense(input, current);
      const categoryChanged = current.category !== next.category;
      if (categoryChanged) await requireActiveCategory(db, actor.workspaceId, next.category, "expense");
      if (current.voided) throw new ExpenseError("voided", 409);
      const revision = requireReviewedRevision(input, current.revision);
      const payerChanged = current.payment.payer.id !== next.payerId;
      if (payerChanged) await requirePayer(actor.workspaceId, next.payerId);
      const wallet = await reviewMovementWallets(db, actor.workspaceId, input, paymentImpact(current), nextImpact(next));
      const previousValues = previousValuesOfCorrection(current, next, wallet.link);
      const target = `id = ? AND household_id = ? AND revision = ?
        AND NOT EXISTS (SELECT 1 FROM expense_voids WHERE expense_id = expenses.id)
        AND ${writerStillActive} AND (? = 0 OR ${payerStillActive}) AND ${retainedOrActiveCategory("expense")} AND ${wallet.guard}`;
      const values = [id, actor.workspaceId, revision, actor.workspaceId, actor.id, Number(payerChanged), actor.workspaceId, next.payerId, next.category, actor.workspaceId, next.category, ...wallet.values];
      if (Object.keys(previousValues).length === 0) {
        if (await db.prepare(`SELECT 1 FROM expenses WHERE ${target}`).bind(...values).first()) return current;
        return explainRejectedWrite(actor);
      }

      // Only the batch that appends a Correction for this revision can update its Expense and Payment.
      const correctionId = crypto.randomUUID();
      const [history, , , ...results] = await db.batch<ExpenseRow>([
        db.prepare(`INSERT INTO expense_corrections (id, expense_id, revision, corrected_by, corrected_at, previous_values)
          SELECT ?, id, revision + 1, ?, ?, ? FROM expenses
          WHERE ${target}`)
          .bind(correctionId, actor.id, new Date().toISOString(), JSON.stringify(previousValues), ...values),
        db.prepare(`UPDATE expenses SET category = ?, billing_from = ?, billing_through = ?, note = ?, revision = revision + 1
          WHERE id = (SELECT expense_id FROM expense_corrections WHERE id = ?)`)
          .bind(next.category, next.billingFrom, next.billingThrough, next.note, correctionId),
        db.prepare(`UPDATE payments SET payer_id = ?, paid_on = ?, original_amount = ?, currency = ?, rate = ?, wallet_id = ?, included_in_opening_balance = ?
          WHERE expense_id = (SELECT expense_id FROM expense_corrections WHERE id = ?)`)
          .bind(next.payerId, next.paidOn, next.amount, next.currency, next.rate, wallet.link?.id ?? null, Number(wallet.link?.includedInOpeningBalance ?? false), correctionId),
        ...(wallet.restore ? [wallet.restore] : []),
        db.prepare(`${expenseDetails} WHERE e.id = (SELECT expense_id FROM expense_corrections WHERE id = ?)`).bind(correctionId),
      ]);
      if (history.meta.changes === 0) return explainRejectedWrite(actor, payerChanged ? next.payerId : undefined, categoryChanged ? next.category : undefined);
      return { ...asExpense(results.at(-1)!.results[0]), ...(wallet.restoredWallets.length && { restoredWallets: wallet.restoredWallets }) };
    },
    async delete(id: string, input: unknown): Promise<{ deleted: true; restoredWallets?: string[] }> {
      const actor = await requireWriter();
      const current = await getExpense(actor.workspaceId, id);
      const revision = requireReviewedRevision(input, current.revision);
      const wallet = await reviewMovementWallets(db, actor.workspaceId, input, paymentImpact(current));
      const target = `id = ? AND household_id = ? AND revision = ? AND ${writerStillActive}`;
      const values = [id, actor.workspaceId, revision, actor.workspaceId, actor.id];
      const linked = `expense_id = (SELECT id FROM expenses WHERE ${target} AND ${wallet.guard})`;
      const removedPayment = `${target} AND NOT EXISTS (SELECT 1 FROM payments WHERE expense_id = expenses.id)`;
      const [, , , deleted] = await db.batch([
        db.prepare(`DELETE FROM expense_corrections WHERE ${linked}`).bind(...values, ...wallet.values),
        db.prepare(`DELETE FROM payments WHERE ${linked}`).bind(...values, ...wallet.values),
        db.prepare(`DELETE FROM expense_voids WHERE expense_id = (SELECT id FROM expenses WHERE ${removedPayment})`).bind(...values),
        db.prepare(`DELETE FROM expenses WHERE ${removedPayment}`).bind(...values),
        ...(wallet.restore ? [wallet.restore] : []),
      ]);
      if (deleted.meta.changes === 0) await explainRejectedWrite(actor);
      return { deleted: true, ...(wallet.restoredWallets.length && { restoredWallets: wallet.restoredWallets }) };
    },
    async history(after: string | null = null, filters: Partial<ExpenseHistoryFilters> = {}): Promise<ExpenseHistoryPage> {
      return workspaceTransactions(db, verifiedIdentity).expenseHistory(after, filters);
    },
    async reviewMonth(month: unknown): Promise<MonthReview> {
      const actor = await requireMembership();
      if (!isMonth(month)) throw new ExpenseError("month");
      const { results } = await db.prepare(`${expenseDetails}
        WHERE e.household_id = ? AND p.paid_on BETWEEN ? AND ?
        ${expenseOrder}`)
        .bind(actor.workspaceId, `${month}-01`, `${month}-31`).all<ExpenseRow>();
      const expenses: Expense[] = [];
      const voidedExpenses: Expense[] = [];
      const paymentsByCategory = new Map<Category, Expense["payment"][]>();
      for (const row of results) {
        const expense = asExpense(row);
        if (expense.voided) {
          voidedExpenses.push(expense);
          continue;
        }
        expenses.push(expense);
        const { category, payment } = expense;
        const payments = paymentsByCategory.get(category) ?? [];
        payments.push(payment);
        paymentsByCategory.set(category, payments);
      }
      const byCategory = Array.from(paymentsByCategory, ([category, payments]) => ({
        category, convertedTotal: sumPayments(payments).convertedTotal,
      })).sort((left, right) => compareAmounts(right.convertedTotal, left.convertedTotal));
      return { ...sumPayments(expenses.map(expense => expense.payment)), byCategory, expenses, voidedExpenses };
    },
  };
}
