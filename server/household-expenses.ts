import { categories, type Category, type Currency, type ErrorCode, type Expense, type MonthReview, type Parent } from "../shared/expenses.ts";
import { parseAmount, parsePaymentRate, sumPayments, usdEquivalent } from "../shared/money.ts";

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
  category: Category;
  recorderId: string;
  recorderName: string;
  recorderNameAr: string;
  billingFrom: string | null;
  billingThrough: string | null;
  paymentId: string;
  payerId: string;
  payerName: string;
  payerNameAr: string;
  paidOn: string;
  originalAmount: string;
  currency: Currency;
  rate: string | null;
};

const expenseDetails = `
  SELECT e.id, e.category, e.billing_from AS billingFrom, e.billing_through AS billingThrough,
    r.id AS recorderId, r.name AS recorderName, r.name_ar AS recorderNameAr,
    p.id AS paymentId, p.paid_on AS paidOn, p.original_amount AS originalAmount, p.currency, p.rate,
    a.id AS payerId, a.name AS payerName, a.name_ar AS payerNameAr
  FROM expenses e
  JOIN payments p ON p.expense_id = e.id
  JOIN household_members r ON r.id = e.recorder_id
  JOIN household_members a ON a.id = p.payer_id`;

function asExpense(row: ExpenseRow): Expense {
  return {
    id: row.id,
    category: row.category,
    recorder: { id: row.recorderId, name: row.recorderName, nameAr: row.recorderNameAr },
    billingMonths: row.billingFrom && row.billingThrough ? { from: row.billingFrom, through: row.billingThrough } : null,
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

function isMonth(value: unknown): value is string {
  return typeof value === "string" && /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

function isPaymentDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validateExpense(input: unknown) {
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
  const from = data.billingFrom === "" || data.billingFrom === undefined ? null : data.billingFrom;
  const through = data.billingThrough === "" || data.billingThrough === undefined ? from : data.billingThrough;
  if ((from !== null || through !== null) && (!isMonth(from) || !isMonth(through) || through < from)) {
    throw new ExpenseError("billing-months");
  }
  return { category, currency, paidOn, payerId, amount, rate, billingFrom: from as string | null, billingThrough: through as string | null };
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
    const result = await db.prepare(`${expenseDetails} WHERE e.household_id = ? AND e.id = ?`).bind(householdId, id).first<ExpenseRow>();
    if (!result) throw new ExpenseError("not-found", 404);
    return asExpense(result);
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
      const payer = await db.prepare(`SELECT id FROM household_members
        WHERE household_id = ? AND id = ? AND role = 'parent' AND active = 1`).bind(actor.householdId, expense.payerId).first();
      if (!payer) throw new ExpenseError("payer");
      const expenseId = crypto.randomUUID();
      await db.batch([
        db.prepare(`INSERT INTO expenses (id, household_id, category, recorder_id, billing_from, billing_through, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)`).bind(expenseId, actor.householdId, expense.category, actor.id,
          expense.billingFrom, expense.billingThrough, new Date().toISOString()),
        db.prepare(`INSERT INTO payments (id, expense_id, payer_id, paid_on, original_amount, currency, rate)
          VALUES (?, ?, ?, ?, ?, ?, ?)`).bind(crypto.randomUUID(), expenseId, expense.payerId, expense.paidOn,
          expense.amount, expense.currency, expense.rate),
      ]);
      return getExpense(actor.householdId, expenseId);
    },
    async lookup(id: string) {
      const actor = await requireParent();
      return getExpense(actor.householdId, id);
    },
    async reviewMonth(month: unknown): Promise<MonthReview> {
      const actor = await requireParent();
      if (!isMonth(month)) throw new ExpenseError("month");
      const { results } = await db.prepare(`${expenseDetails}
        WHERE e.household_id = ? AND p.paid_on BETWEEN ? AND ?
        ORDER BY p.paid_on DESC, e.created_at DESC, e.id DESC`)
        .bind(actor.householdId, `${month}-01`, `${month}-31`).all<ExpenseRow>();
      const expenses = results.map(asExpense);
      const paymentsByCategory = new Map<Category, Expense["payment"][]>();
      for (const { category, payment } of expenses) {
        const payments = paymentsByCategory.get(category) ?? [];
        payments.push(payment);
        paymentsByCategory.set(category, payments);
      }
      const byCategory = Array.from(paymentsByCategory, ([category, payments]) => ({
        category, convertedTotal: sumPayments(payments).convertedTotal,
      })).sort((left, right) => Number(right.convertedTotal) - Number(left.convertedTotal));
      return { ...sumPayments(expenses.map(expense => expense.payment)), byCategory, expenses };
    },
  };
}
