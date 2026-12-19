import { isCalendarDate } from "../shared/calendar.ts";
import { categories, expenseNoteMaxLength, isMonth, type ExpenseHistoryFilters, type ExpenseHistoryPage, type Member } from "../shared/expenses.ts";
import { incomeCategoryLabels } from "../shared/income.ts";
import { summarizeCashFlow } from "../shared/money.ts";
import type { Transaction, TransactionHistoryFilters, TransactionHistoryPage, TransactionType } from "../shared/transactions.ts";
import { RequestError } from "./request-error.ts";
import { asExpense, asIncome, expenseDetails, incomeDetails, type ExpenseRow, type IncomeRow } from "./transaction-sources.ts";
import { requireActiveMembership, writerRoleList } from "./workspace-memberships.ts";

const historyPageSize = 25;
type Cursor = [effectiveDate: string, createdAt: string, id: string];
type TransactionRow = { type: "expense"; row: ExpenseRow } | { type: "income"; row: IncomeRow };

function parseCursor(value: string | null): Cursor | null {
  if (value === null) return null;
  if (value.length > 256) throw new RequestError("request");
  let parts: unknown;
  try { parts = JSON.parse(value); }
  catch { throw new RequestError("request"); }
  if (!Array.isArray(parts) || parts.length !== 3) throw new RequestError("request");
  const [date, createdAt, id] = parts;
  if (!isCalendarDate(date) || typeof createdAt !== "string" || !createdAt || typeof id !== "string" || !id) {
    throw new RequestError("request");
  }
  return [date, createdAt, id];
}

function keyOf(transaction: TransactionRow): Cursor {
  const date = transaction.type === "expense" ? transaction.row.paidOn : transaction.row.receivedOn;
  return [date, transaction.row.createdAt, `${transaction.type}:${transaction.row.id}`];
}

function compareKeys(left: Cursor, right: Cursor): number {
  for (let index = 0; index < left.length; index++) {
    if (left[index] > right[index]) return -1;
    if (left[index] < right[index]) return 1;
  }
  return 0;
}

function project(transaction: TransactionRow): Transaction {
  if (transaction.type === "expense") {
    const expense = asExpense(transaction.row);
    const { originalAmount, currency, rate, usdEquivalent, paidOn } = expense.payment;
    return {
      id: `expense:${expense.id}`, type: "expense", effectiveDate: paidOn, createdAt: transaction.row.createdAt, revision: expense.revision,
      category: expense.category, note: expense.note, recorder: expense.recorder,
      originalAmount, currency, rate, usdEquivalent, voided: expense.voided, source: expense,
    };
  }
  const income = asIncome(transaction.row);
  const { id, receivedOn, category, note, recorder, originalAmount, currency, rate, usdEquivalent } = income;
  return {
    id: `income:${id}`, type: "income", effectiveDate: receivedOn, createdAt: transaction.row.createdAt, revision: transaction.row.revision,
    category, note, recorder, originalAmount, currency, rate, usdEquivalent, voided: null, source: income,
  };
}

function validateFilters(filters: Partial<TransactionHistoryFilters>): TransactionHistoryFilters {
  const { type = "", category = "", month = "", recorder = "", status = "" } = filters;
  const note = filters.note?.trim().toLowerCase() ?? "";
  if ((type && type !== "income" && type !== "expense") ||
    (category && !Object.hasOwn(categories, category) && !Object.hasOwn(incomeCategoryLabels, category)) ||
    (month && !isMonth(month)) || (status && status !== "active" && status !== "voided") ||
    (filters.note?.trim().length ?? 0) > expenseNoteMaxLength) throw new RequestError("request");
  return { type, category, month, recorder, status, note };
}

function filteredSource(db: D1Database, workspaceId: string, filters: TransactionHistoryFilters, type: TransactionType) {
  const isExpense = type === "expense";
  const source = isExpense ? `${expenseDetails} WHERE e.household_id = ?` : `${incomeDetails} WHERE i.household_id = ?`;
  const dateColumn = isExpense ? "paidOn" : "receivedOn";
  const conditions: string[] = [];
  const values = [workspaceId];
  if (filters.status === "voided") conditions.push(isExpense ? "voided IS NOT NULL" : "0");
  if (filters.status === "active" && isExpense) conditions.push("voided IS NULL");
  if (filters.note) conditions.push("note IS NOT NULL");
  if (filters.category) {
    conditions.push("category = ?");
    values.push(filters.category);
  }
  if (filters.month) {
    conditions.push(`${dateColumn} BETWEEN ? AND ?`);
    values.push(`${filters.month}-01`, `${filters.month}-31`);
  }
  if (filters.recorder) {
    conditions.push("recorderId = ?");
    values.push(filters.recorder);
  }
  const where = conditions.length ? ` WHERE ${conditions.join(" AND ")}` : "";
  return db.prepare(`SELECT * FROM (${source})${where}`).bind(...values);
}

export function workspaceTransactions(db: D1Database, identity: string | null) {
  async function read(workspaceId: string, cursor: Cursor | null, input: Partial<TransactionHistoryFilters>): Promise<TransactionHistoryPage> {
    const filters = validateFilters(input);
    const { type, note } = filters;
    const includesExpenses = type !== "income";
    const includesIncome = type !== "expense";
    const monthQueries: string[] = [];
    const recorderQueries: string[] = [];
    const sourceQueries: D1PreparedStatement[] = [];
    if (includesExpenses) {
      monthQueries.push(`SELECT DISTINCT substr(p.paid_on, 1, 7) AS month FROM payments p
        JOIN expenses e ON e.id = p.expense_id WHERE e.household_id = ?`);
      recorderQueries.push("EXISTS (SELECT 1 FROM expenses e WHERE e.household_id = m.household_id AND e.recorder_id = m.id)");
      sourceQueries.push(filteredSource(db, workspaceId, filters, "expense"));
    }
    if (includesIncome) {
      monthQueries.push("SELECT DISTINCT substr(i.received_on, 1, 7) AS month FROM income i WHERE i.household_id = ?");
      recorderQueries.push("EXISTS (SELECT 1 FROM income i WHERE i.household_id = m.household_id AND i.recorder_id = m.id)");
      sourceQueries.push(filteredSource(db, workspaceId, filters, "income"));
    }
    const [months, recorders, ...sourceResults] = await db.batch([
      db.prepare(`${monthQueries.join(" UNION ")} ORDER BY month DESC`).bind(...monthQueries.map(() => workspaceId)),
      db.prepare(`SELECT m.id, m.name, m.name_ar AS nameAr FROM household_members m
        WHERE m.household_id = ? AND ((m.active = 1 AND m.workspace_role IN (${writerRoleList}))
          OR ${recorderQueries.join(" OR ")}) ORDER BY m.id`).bind(workspaceId),
      ...sourceQueries,
    ]);

    // Unicode Note matching is shared by paging and totals, including legacy records.
    const matchesNote = (row: { note: string | null }) => !note || row.note?.toLowerCase().includes(note);
    const expenses = includesExpenses ? (sourceResults[0].results as ExpenseRow[]).filter(matchesNote) : [];
    const income = includesIncome ? (sourceResults[includesExpenses ? 1 : 0].results as IncomeRow[]).filter(matchesNote) : [];
    const matches: TransactionRow[] = [
      ...expenses.map(row => ({ type: "expense" as const, row })),
      ...income.map(row => ({ type: "income" as const, row })),
    ];
    matches.sort((left, right) => compareKeys(keyOf(left), keyOf(right)));
    const firstOlder = cursor ? matches.findIndex(row => compareKeys(keyOf(row), cursor) > 0) : 0;
    const start = firstOlder < 0 ? matches.length : firstOlder;
    const page = matches.slice(start, start + historyPageSize);
    const last = page.at(-1);
    return {
      transactions: page.map(project),
      nextCursor: last && start + page.length < matches.length ? JSON.stringify(keyOf(last)) : null,
      summary: { matchCount: matches.length, ...summarizeCashFlow(income, expenses.filter(row => !row.voided)) },
      months: (months.results as { month: string }[]).map(row => row.month),
      recorders: recorders.results as Member[],
    };
  }

  return {
    async history(after: string | null = null, filters: Partial<TransactionHistoryFilters> = {}): Promise<TransactionHistoryPage> {
      const actor = await requireActiveMembership(db, identity);
      const cursor = parseCursor(after);
      if (cursor && !/^(expense|income):.+$/.test(cursor[2])) throw new RequestError("request");
      return read(actor.workspaceId, cursor, filters);
    },
    async expenseHistory(after: string | null = null, filters: Partial<ExpenseHistoryFilters> = {}): Promise<ExpenseHistoryPage> {
      const actor = await requireActiveMembership(db, identity);
      const { category, status } = filters;
      if ((category && !Object.hasOwn(categories, category)) || (status && status !== "paid" && status !== "voided")) throw new RequestError("request");
      const legacyCursor = parseCursor(after);
      const cursor: Cursor | null = legacyCursor && [legacyCursor[0], legacyCursor[1], `expense:${legacyCursor[2]}`];
      const page = await read(actor.workspaceId, cursor, { ...filters, type: "expense", status: status === "paid" ? "active" : status });
      const expenses = page.transactions.filter(transaction => transaction.type === "expense");
      const last = expenses.at(-1);
      return {
        expenses: expenses.map(transaction => transaction.source),
        nextCursor: page.nextCursor && last ? JSON.stringify([last.effectiveDate, last.createdAt, last.source.id]) : null,
        summary: { matchCount: page.summary.matchCount, ...page.summary.spent },
        paymentMonths: page.months,
        recorders: page.recorders,
      };
    },
  };
}
