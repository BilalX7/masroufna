import { categories, expenseNoteMaxLength, isMonth, type Category, type Correction, type Currency, type ErrorCode, type Expense, type ExpenseDetails, type ExpenseHistoryFilters, type ExpenseHistoryPage, type ExpenseVoid, type MonthReview, type Parent } from "../shared/expenses.ts";
import { compareAmounts, parseAmount, parsePaymentRate, sumPayments, usdEquivalent } from "../shared/money.ts";

export class ExpenseError extends Error {
  readonly code: ErrorCode;
  readonly status: number;

  constructor(code: ErrorCode, status = 400) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

type HouseholdParent = Parent & { householdId: string };
type ExpenseRow = {
  id: string;
  createdAt: string;
  revision: number;
  category: Category;
  recorderId: string;
  recorderName: string;
  recorderNameAr: string;
  billingFrom: string | null;
  billingThrough: string | null;
  note: string | null;
  paymentId: string;
  payerId: string;
  payerName: string;
  payerNameAr: string;
  paidOn: string;
  originalAmount: string;
  currency: Currency;
  rate: string | null;
  voided: string | null;
};

const expenseDetails = `
  SELECT e.id, e.created_at AS createdAt, e.revision, e.category, e.note, e.billing_from AS billingFrom, e.billing_through AS billingThrough,
    r.id AS recorderId, r.name AS recorderName, r.name_ar AS recorderNameAr,
    p.id AS paymentId, p.paid_on AS paidOn, p.original_amount AS originalAmount, p.currency, p.rate,
    a.id AS payerId, a.name AS payerName, a.name_ar AS payerNameAr,
    CASE WHEN v.expense_id IS NOT NULL THEN json_object(
      'voidedBy', json_object('id', m.id, 'name', m.name, 'nameAr', m.name_ar),
      'voidedAt', v.voided_at, 'reason', v.reason
    ) END AS voided
  FROM expenses e
  JOIN payments p ON p.expense_id = e.id
  JOIN household_members r ON r.id = e.recorder_id
  JOIN household_members a ON a.id = p.payer_id
  LEFT JOIN expense_voids v ON v.expense_id = e.id
  LEFT JOIN household_members m ON m.id = v.voided_by`;

const expenseById = `${expenseDetails} WHERE e.household_id = ? AND e.id = ?`;
const expenseOrder = "ORDER BY p.paid_on DESC, e.created_at DESC, e.id DESC";
const historyPageSize = 25;

function asExpense(row: ExpenseRow): Expense {
  return {
    id: row.id,
    revision: row.revision,
    category: row.category,
    recorder: { id: row.recorderId, name: row.recorderName, nameAr: row.recorderNameAr },
    billingMonths: row.billingFrom && row.billingThrough ? { from: row.billingFrom, through: row.billingThrough } : null,
    note: row.note,
    voided: row.voided ? JSON.parse(row.voided) as ExpenseVoid : null,
    payment: {
      id: row.paymentId,
      payer: { id: row.payerId, name: row.payerName, nameAr: row.payerNameAr },
      paidOn: row.paidOn,
      originalAmount: row.originalAmount,
      currency: row.currency,
      rate: row.rate,
      usdEquivalent: usdEquivalent(row.originalAmount, row.rate),
    },
  };
}

function isPaymentDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function parseHistoryCursor(value: string | null): [paidOn: string, createdAt: string, id: string] | null {
  if (value === null) return null;
  if (value.length > 256) throw new ExpenseError("request");
  let parts: unknown;
  try { parts = JSON.parse(value); }
  catch { throw new ExpenseError("request"); }
  if (!Array.isArray(parts) || parts.length !== 3) throw new ExpenseError("request");
  const [paidOn, createdAt, id] = parts;
  if (!isPaymentDate(paidOn) || typeof createdAt !== "string" || !createdAt || typeof id !== "string" || !id) {
    throw new ExpenseError("request");
  }
  return [paidOn, createdAt, id];
}

function validateExpense(input: unknown, current?: Expense) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new ExpenseError("request");
  const data = input as Record<string, unknown>;
  const { category, currency, paidOn, payerId } = data;
  if (typeof category !== "string" || !Object.hasOwn(categories, category)) throw new ExpenseError("category");
  if (currency !== "USD" && currency !== "LBP") throw new ExpenseError("currency");
  if (!isPaymentDate(paidOn)) throw new ExpenseError("payment-date");
  if (typeof payerId !== "string" || !payerId) throw new ExpenseError("payer");
  const amount = parseAmount(data.amount);
  if (amount === null) throw new ExpenseError("amount");
  const rate = currency === "LBP" ? parsePaymentRate(data.rate) : null;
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
  return { category: category as Category, currency, paidOn, payerId, amount, rate, billingFrom: from as string | null, billingThrough: through as string | null, note };
}

function previousValuesOfCorrection(current: Expense, next: ReturnType<typeof validateExpense>): Correction["previousValues"] {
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
  if ((billingMonths?.from ?? null) !== next.billingFrom || (billingMonths?.through ?? null) !== next.billingThrough) {
    previous.billingMonths = billingMonths;
  }
  return previous;
}

function requireExpenseRevision(input: unknown, current: Expense): number {
  const revision = input && typeof input === "object" && "revision" in input ? input.revision : undefined;
  if (typeof revision !== "number" || !Number.isSafeInteger(revision) || revision < 0) throw new ExpenseError("request");
  if (revision !== current.revision) throw new ExpenseError("conflict", 409);
  return revision;
}

export function householdExpenses(db: D1Database, verifiedIdentity: string | null) {
  async function requireParent(): Promise<HouseholdParent> {
    if (verifiedIdentity === null) throw new ExpenseError("sign-in", 401);
    const parent = await db.prepare(`SELECT id, household_id AS householdId, name, name_ar AS nameAr
      FROM household_members WHERE identity_id = ? AND role = 'parent' AND active = 1`).bind(verifiedIdentity).first<HouseholdParent>();
    if (!parent) throw new ExpenseError("forbidden", 403);
    return parent;
  }

  async function getExpense(householdId: string, id: string): Promise<Expense> {
    const result = await db.prepare(expenseById).bind(householdId, id).first<ExpenseRow>();
    if (!result) throw new ExpenseError("not-found", 404);
    return asExpense(result);
  }

  async function requirePayer(householdId: string, id: string) {
    const payer = await db.prepare(`SELECT id FROM household_members
      WHERE household_id = ? AND id = ? AND role = 'parent' AND active = 1`).bind(householdId, id).first();
    if (!payer) throw new ExpenseError("payer");
  }

  return {
    async viewer() {
      const { householdId, ...parent } = await requireParent();
      const { results: parents } = await db.prepare(`SELECT id, name, name_ar AS nameAr FROM household_members
        WHERE household_id = ? AND role = 'parent' AND active = 1 ORDER BY id`).bind(householdId).all<Parent>();
      return { parent, parents };
    },
    async record(input: unknown) {
      const actor = await requireParent();
      const expense = validateExpense(input);
      await requirePayer(actor.householdId, expense.payerId);
      const expenseId = crypto.randomUUID();
      await db.batch([
        db.prepare(`INSERT INTO expenses (id, household_id, category, recorder_id, billing_from, billing_through, note, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).bind(expenseId, actor.householdId, expense.category, actor.id,
          expense.billingFrom, expense.billingThrough, expense.note, new Date().toISOString()),
        db.prepare(`INSERT INTO payments (id, expense_id, payer_id, paid_on, original_amount, currency, rate)
          VALUES (?, ?, ?, ?, ?, ?, ?)`).bind(crypto.randomUUID(), expenseId, expense.payerId, expense.paidOn,
          expense.amount, expense.currency, expense.rate),
      ]);
      return getExpense(actor.householdId, expenseId);
    },
    async lookup(id: string): Promise<ExpenseDetails> {
      const actor = await requireParent();
      const expense = await getExpense(actor.householdId, id);
      const { results } = await db.prepare(`
        SELECT c.id AS correctionId, c.corrected_at AS correctedAt, c.previous_values AS previousValues,
          m.id, m.name, m.name_ar AS nameAr
        FROM expense_corrections c JOIN household_members m ON m.id = c.corrected_by
        WHERE c.expense_id = ? AND c.revision <= ?
        ORDER BY c.revision DESC`).bind(id, expense.revision)
        .all<Parent & { correctionId: string; correctedAt: string; previousValues: string }>();
      return { ...expense, corrections: results.map(({ correctionId, correctedAt, previousValues, ...correctedBy }) => ({
        id: correctionId, correctedAt, correctedBy, previousValues: JSON.parse(previousValues) as Correction["previousValues"],
      })) };
    },
    async correct(id: string, input: unknown): Promise<Expense> {
      const actor = await requireParent();
      const current = await getExpense(actor.householdId, id);
      const next = validateExpense(input, current);
      if (current.voided) throw new ExpenseError("voided", 409);
      const revision = requireExpenseRevision(input, current);
      if (current.payment.payer.id !== next.payerId) await requirePayer(actor.householdId, next.payerId);
      const previousValues = previousValuesOfCorrection(current, next);
      if (Object.keys(previousValues).length === 0) return current;

      // Only the batch that appends a Correction for this revision can update its Expense and Payment.
      const correctionId = crypto.randomUUID();
      const [history, , , updated] = await db.batch<ExpenseRow>([
        db.prepare(`INSERT INTO expense_corrections (id, expense_id, revision, corrected_by, corrected_at, previous_values)
          SELECT ?, id, revision + 1, ?, ?, ? FROM expenses
          WHERE id = ? AND household_id = ? AND revision = ?
            AND NOT EXISTS (SELECT 1 FROM expense_voids WHERE expense_id = expenses.id)`).bind(correctionId, actor.id, new Date().toISOString(),
          JSON.stringify(previousValues), id, actor.householdId, revision),
        db.prepare(`UPDATE expenses SET category = ?, billing_from = ?, billing_through = ?, note = ?, revision = revision + 1
          WHERE id = (SELECT expense_id FROM expense_corrections WHERE id = ?)`)
          .bind(next.category, next.billingFrom, next.billingThrough, next.note, correctionId),
        db.prepare(`UPDATE payments SET payer_id = ?, paid_on = ?, original_amount = ?, currency = ?, rate = ?
          WHERE expense_id = (SELECT expense_id FROM expense_corrections WHERE id = ?)`)
          .bind(next.payerId, next.paidOn, next.amount, next.currency, next.rate, correctionId),
        db.prepare(`${expenseDetails} WHERE e.id = (SELECT expense_id FROM expense_corrections WHERE id = ?)`).bind(correctionId),
      ]);
      if (history.meta.changes === 0) throw new ExpenseError("conflict", 409);
      return asExpense(updated.results[0]);
    },
    async delete(id: string, input: unknown): Promise<void> {
      const actor = await requireParent();
      const current = await getExpense(actor.householdId, id);
      const revision = requireExpenseRevision(input, current);
      const target = "id = ? AND household_id = ? AND revision = ?";
      const values = [id, actor.householdId, revision];
      const linked = `expense_id = (SELECT id FROM expenses WHERE ${target})`;
      const [, , , deleted] = await db.batch([
        db.prepare(`DELETE FROM expense_corrections WHERE ${linked}`).bind(...values),
        db.prepare(`DELETE FROM expense_voids WHERE ${linked}`).bind(...values),
        db.prepare(`DELETE FROM payments WHERE ${linked}`).bind(...values),
        db.prepare(`DELETE FROM expenses WHERE ${target}`).bind(...values),
      ]);
      if (deleted.meta.changes === 0) throw new ExpenseError("conflict", 409);
    },
    async history(after: string | null = null, filters: Partial<ExpenseHistoryFilters> = {}): Promise<ExpenseHistoryPage> {
      const actor = await requireParent();
      const cursor = parseHistoryCursor(after);
      const { category, month, recorder, status } = filters;
      const query = filters.note?.trim() ?? "";
      if (query.length > expenseNoteMaxLength || (category && !Object.hasOwn(categories, category)) ||
        (month && !isMonth(month)) || (status && status !== "paid" && status !== "voided")) {
        throw new ExpenseError("request");
      }

      const conditions = ["e.household_id = ?"];
      const values = [actor.householdId];
      if (query) conditions.push("e.note IS NOT NULL");
      if (category) {
        conditions.push("e.category = ?");
        values.push(category);
      }
      if (month) {
        conditions.push("p.paid_on BETWEEN ? AND ?");
        values.push(`${month}-01`, `${month}-31`);
      }
      if (recorder) {
        conditions.push("e.recorder_id = ?");
        values.push(recorder);
      }
      if (status) conditions.push(status === "paid" ? "v.expense_id IS NULL" : "v.expense_id IS NOT NULL");

      const [rows, months, recorders] = await Promise.all([
        db.prepare(`${expenseDetails} WHERE ${conditions.join(" AND ")} ${expenseOrder}`).bind(...values).all<ExpenseRow>(),
        db.prepare(`SELECT DISTINCT substr(p.paid_on, 1, 7) AS month FROM payments p
          JOIN expenses e ON e.id = p.expense_id WHERE e.household_id = ? ORDER BY month DESC`)
          .bind(actor.householdId).all<{ month: string }>(),
        db.prepare(`SELECT id, name, name_ar AS nameAr FROM household_members
          WHERE household_id = ? AND role = 'parent' ORDER BY id`).bind(actor.householdId).all<Parent>(),
      ]);
      // Use Unicode case conversion for Notes and keep the matches shared between paging and totals.
      const note = query.toLowerCase();
      const matches = note ? rows.results.filter(row => row.note?.toLowerCase().includes(note)) : rows.results;
      let start = 0;
      if (cursor) {
        const [paidOn, createdAt, id] = cursor;
        const firstOlder = matches.findIndex(row => row.paidOn < paidOn ||
          (row.paidOn === paidOn && (row.createdAt < createdAt || (row.createdAt === createdAt && row.id < id))));
        start = firstOlder < 0 ? matches.length : firstOlder;
      }
      const page = matches.slice(start, start + historyPageSize);
      const last = page.at(-1);
      return {
        expenses: page.map(asExpense),
        nextCursor: last && start + page.length < matches.length ? JSON.stringify([last.paidOn, last.createdAt, last.id]) : null,
        summary: { matchCount: matches.length, ...sumPayments(matches.filter(row => !row.voided)) },
        paymentMonths: months.results.map(row => row.month),
        recorders: recorders.results,
      };
    },
    async reviewMonth(month: unknown): Promise<MonthReview> {
      const actor = await requireParent();
      if (!isMonth(month)) throw new ExpenseError("month");
      const { results } = await db.prepare(`${expenseDetails}
        WHERE e.household_id = ? AND p.paid_on BETWEEN ? AND ?
        ${expenseOrder}`)
        .bind(actor.householdId, `${month}-01`, `${month}-31`).all<ExpenseRow>();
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
