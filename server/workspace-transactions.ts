import { isCalendarDate } from "../shared/calendar.ts";
import { expenseNoteMaxLength, isMonth, type ExpenseHistoryFilters, type ExpenseHistoryPage, type Member } from "../shared/expenses.ts";
import { uncategorizedIncomeCategory } from "../shared/income.ts";
import { summarizeCashFlow } from "../shared/money.ts";
import { transactionKinds, unlinkedWalletFilter, type Transaction, type TransactionHistoryFilters, type TransactionHistoryPage,
  type TransactionKind, type TransactionType, type TransactionWalletOption } from "../shared/transactions.ts";
import type { WalletMovementKind } from "../shared/transfers.ts";
import { RequestError } from "./request-error.ts";
import { isRecordId } from "./request-id.ts";
import { asExpense, asIncome, expenseDetails, incomeDetails, type ExpenseRow, type IncomeRow } from "./transaction-sources.ts";
import { activeWorkspaceMember, requireActiveMembership, writerRoleList, type Membership } from "./workspace-memberships.ts";
import { catalogCategoryType } from "./workspace-categories.ts";
import { asTransfer, transferSource, type TransferRow } from "./workspace-transfers.ts";
import { asAdjustment, adjustmentSource, type AdjustmentRow } from "./workspace-adjustments.ts";

const historyPageSize = 25;
type Cursor = [effectiveDate: string, createdAt: string, id: string];
type TransactionRow =
  | { type: "expense"; id: `expense:${string}`; effectiveDate: string; row: ExpenseRow }
  | { type: "income"; id: `income:${string}`; effectiveDate: string; row: IncomeRow }
  | { type: "adjustment"; id: `adjustment:${string}`; effectiveDate: string; row: AdjustmentRow }
  | { type: WalletMovementKind; id: `${WalletMovementKind}:${string}`; effectiveDate: string; row: TransferRow };

type SourceQuery = {
  type: TransactionType | "transfer" | "adjustment";
  rows: D1PreparedStatement;
  months: string;
  historicalRecorders: string;
};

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
  return [transaction.effectiveDate, transaction.row.createdAt, transaction.id];
}

function compareKeys(left: Cursor, right: Cursor): number {
  for (let index = 0; index < left.length; index++) {
    if (left[index] > right[index]) return -1;
    if (left[index] < right[index]) return 1;
  }
  return 0;
}

function project(transaction: TransactionRow): Transaction {
  const { effectiveDate, row: { createdAt, revision } } = transaction;
  if (transaction.type === "expense") {
    const expense = asExpense(transaction.row);
    const { originalAmount, currency, rate, usdEquivalent } = expense.payment;
    return {
      id: transaction.id, type: transaction.type, effectiveDate, createdAt, revision,
      category: expense.category, note: expense.note, recorder: expense.recorder,
      originalAmount, currency, rate, usdEquivalent, voided: expense.voided, source: expense,
    };
  }
  if (transaction.type === "income") {
    const source = asIncome(transaction.row);
    const { category, note, recorder, originalAmount, currency, rate, usdEquivalent } = source;
    return { id: transaction.id, type: transaction.type, effectiveDate, createdAt, revision, originalAmount, currency,
      note, recorder, category, rate, usdEquivalent, voided: null, source };
  }
  if (transaction.type === "adjustment") {
    const source = asAdjustment(transaction.row);
    return { id: transaction.id, type: transaction.type, effectiveDate, createdAt, revision,
      originalAmount: source.originalAmount, currency: source.currency, recorder: source.recorder,
      note: source.reason, category: null, rate: null, usdEquivalent: null, voided: null, source };
  }
  const source = asTransfer(transaction.row);
  const { originalAmount, currency, note, recorder } = source;
  return { id: transaction.id, type: transaction.type, effectiveDate, createdAt, revision, originalAmount, currency,
    note, recorder, category: null, rate: source.exchange?.effectiveRate ?? null, usdEquivalent: null, voided: null, source };
}

type ValidatedFilters = TransactionHistoryFilters & { categoryType: TransactionType | null };

async function validateFilters(db: D1Database, workspaceId: string, filters: Partial<TransactionHistoryFilters>, expenseOnly: boolean): Promise<ValidatedFilters> {
  const { type = "", wallet = "", category = "", month = "", recorder = "", status = "" } = filters;
  const note = filters.note?.trim().toLowerCase() ?? "";
  if ((type && !transactionKinds.includes(type as TransactionKind)) ||
    (wallet && wallet !== unlinkedWalletFilter && !isRecordId(wallet)) ||
    (month && !isMonth(month)) || (status && status !== "active" && status !== "voided") ||
    (filters.note?.trim().length ?? 0) > expenseNoteMaxLength) throw new RequestError("request");
  let categoryType: TransactionType | null = null;
  if (category) {
    categoryType = category === uncategorizedIncomeCategory ? "income" : await catalogCategoryType(db, workspaceId, category);
    if (!categoryType) throw new RequestError("request");
    if (expenseOnly && categoryType !== "expense") throw new RequestError("request");
  }
  return { type, wallet, category, categoryType, month, recorder, status, note };
}

function movementFilter(type: string) {
  if (type === "exchange") return " AND tr.received_amount IS NOT NULL";
  if (type === "transfer") return " AND tr.received_amount IS NULL";
  return "";
}

function filteredSource(db: D1Database, workspaceId: string, filters: ValidatedFilters, type: SourceQuery["type"]) {
  const isExpense = type === "expense";
  const sources = { expense: expenseDetails + " WHERE e.household_id = ?", income: incomeDetails + " WHERE i.household_id = ?",
    transfer: transferSource + " WHERE tr.workspace_id = ?" + movementFilter(filters.type),
    adjustment: adjustmentSource + " WHERE a.workspace_id = ?" };
  const dates = { expense: "paidOn", income: "receivedOn", transfer: "effectiveDate", adjustment: "effectiveDate" };
  const conditions: string[] = [];
  const values = [workspaceId];
  if (filters.wallet === unlinkedWalletFilter) {
    conditions.push(type === "expense" || type === "income" ? "walletId IS NULL" : "0");
  } else if (filters.wallet) {
    conditions.push(type === "transfer" ? "(fromWalletId = ? OR toWalletId = ?)" : "walletId = ?");
    values.push(filters.wallet);
    if (type === "transfer") values.push(filters.wallet);
  }
  if (filters.status === "voided") conditions.push(isExpense ? "voided IS NOT NULL" : "0");
  if (filters.status === "active" && isExpense) conditions.push("voided IS NULL");
  if (filters.note) conditions.push("note IS NOT NULL");
  if (filters.category) {
    if (filters.categoryType === type) {
      conditions.push("category = ?");
      values.push(filters.category);
    } else conditions.push("0");
  }
  if (filters.month) {
    conditions.push(`${dates[type]} BETWEEN ? AND ?`);
    values.push(`${filters.month}-01`, `${filters.month}-31`);
  }
  if (filters.recorder) {
    conditions.push("recorderId = ?");
    values.push(filters.recorder);
  }
  const where = conditions.length ? ` WHERE ${conditions.join(" AND ")}` : "";
  return db.prepare(`SELECT * FROM (${sources[type]})${where}`).bind(...values);
}

export function workspaceTransactions(db: D1Database, identity: string | null) {
  async function read(actor: Membership, cursor: Cursor | null, input: Partial<TransactionHistoryFilters>, expenseOnly = false): Promise<TransactionHistoryPage> {
    const { workspaceId } = actor;
    const filters = await validateFilters(db, workspaceId, input, expenseOnly);
    const { type, note } = filters;
    const sources: SourceQuery[] = [];
    if (!type || type === "expense") {
      sources.push({
        type: "expense", rows: filteredSource(db, workspaceId, filters, "expense"),
        months: `SELECT DISTINCT substr(p.paid_on, 1, 7) AS month FROM payments p
          JOIN expenses e ON e.id = p.expense_id WHERE e.household_id = ?`,
        historicalRecorders: "EXISTS (SELECT 1 FROM expenses e WHERE e.household_id = m.household_id AND e.recorder_id = m.id)",
      });
    }
    if (!type || type === "income") {
      sources.push({
        type: "income", rows: filteredSource(db, workspaceId, filters, "income"),
        months: "SELECT DISTINCT substr(i.received_on, 1, 7) AS month FROM income i WHERE i.household_id = ?",
        historicalRecorders: "EXISTS (SELECT 1 FROM income i WHERE i.household_id = m.household_id AND i.recorder_id = m.id)",
      });
    }
    if (!expenseOnly && (!type || type === "transfer" || type === "exchange")) {
      sources.push({
        type: "transfer", rows: filteredSource(db, workspaceId, filters, "transfer"),
        months: "SELECT DISTINCT substr(tr.effective_date, 1, 7) AS month FROM wallet_transfers tr WHERE tr.workspace_id = ?" + movementFilter(type),
        historicalRecorders: `EXISTS (SELECT 1 FROM wallet_transfers tr WHERE tr.workspace_id = m.household_id AND tr.recorder_id = m.id${movementFilter(type)})`,
      });
    }
    if (!expenseOnly && (!type || type === "adjustment")) {
      sources.push({
        type: "adjustment", rows: filteredSource(db, workspaceId, filters, "adjustment"),
        months: "SELECT DISTINCT substr(a.effective_date, 1, 7) AS month FROM wallet_adjustments a WHERE a.workspace_id = ?",
        historicalRecorders: "EXISTS (SELECT 1 FROM wallet_adjustments a WHERE a.workspace_id = m.household_id AND a.recorder_id = m.id)",
      });
    }
    const [membership, months, recorders, ...sourceResults] = await db.batch([
      db.prepare(activeWorkspaceMember).bind(workspaceId, actor.id),
      db.prepare(`${sources.map(source => source.months).join(" UNION ")} ORDER BY month DESC`).bind(...sources.map(() => workspaceId)),
      db.prepare(`SELECT m.id, m.name, m.name_ar AS nameAr FROM household_members m
        WHERE m.household_id = ? AND ((m.active = 1 AND m.workspace_role IN (${writerRoleList}))
          OR ${sources.map(source => source.historicalRecorders).join(" OR ")}) ORDER BY m.id`).bind(workspaceId),
      ...sources.map(source => source.rows),
      ...(!expenseOnly ? [db.prepare("SELECT id, name, currency, archived FROM wallets WHERE workspace_id = ? ORDER BY archived, name_key, id").bind(workspaceId)] : []),
    ]);
    if (!membership.results.length) throw new RequestError("forbidden", 403);

    // Unicode Note matching is shared by paging and totals, including legacy records.
    const matchesNote = (row: { note: string | null }) => !note || row.note?.toLowerCase().includes(note);
    const rowsByType = new Map(sources.map((source, index) => [source.type, sourceResults[index].results] as const));
    const expenses = ((rowsByType.get("expense") ?? []) as ExpenseRow[]).filter(matchesNote);
    const income = ((rowsByType.get("income") ?? []) as IncomeRow[]).filter(matchesNote);
    const transfers = ((rowsByType.get("transfer") ?? []) as TransferRow[]).filter(matchesNote);
    const adjustments = ((rowsByType.get("adjustment") ?? []) as AdjustmentRow[]).filter(matchesNote);
    const matches: TransactionRow[] = [
      ...expenses.map((row): TransactionRow => ({ type: "expense", id: `expense:${row.id}`, effectiveDate: row.paidOn, row })),
      ...income.map((row): TransactionRow => ({ type: "income", id: `income:${row.id}`, effectiveDate: row.receivedOn, row })),
      ...adjustments.map((row): TransactionRow => ({ type: "adjustment", id: `adjustment:${row.id}`, effectiveDate: row.effectiveDate, row })),
      ...transfers.map((row): TransactionRow => {
        const type = row.receivedAmount === null ? "transfer" : "exchange";
        return { type, id: `${type}:${row.id}`, effectiveDate: row.effectiveDate, row };
      }),
    ];
    matches.sort((left, right) => compareKeys(keyOf(left), keyOf(right)));
    const firstOlder = cursor ? matches.findIndex(row => compareKeys(keyOf(row), cursor) > 0) : 0;
    const start = firstOlder < 0 ? matches.length : firstOlder;
    const page = matches.slice(start, start + historyPageSize);
    const last = page.at(-1);
    const activeExpenses = expenses.filter(row => !row.voided);
    const wallets = sourceResults[sources.length]?.results as (Omit<TransactionWalletOption, "archived"> & { archived: number })[] | undefined;
    return {
      transactions: page.map(project),
      nextCursor: last && start + page.length < matches.length ? JSON.stringify(keyOf(last)) : null,
      summary: { matchCount: matches.length, ...((transfers.length || adjustments.length) && { cashFlowMatchCount: income.length + activeExpenses.length }),
        ...summarizeCashFlow(income, activeExpenses) },
      months: (months.results as { month: string }[]).map(row => row.month),
      recorders: recorders.results as Member[],
      ...(wallets?.length && { wallets: wallets.map(wallet => ({ ...wallet, archived: wallet.archived === 1 })) }),
    };
  }

  return {
    async history(after: string | null = null, filters: Partial<TransactionHistoryFilters> = {}): Promise<TransactionHistoryPage> {
      const actor = await requireActiveMembership(db, identity);
      const cursor = parseCursor(after);
      if (cursor && !/^(expense|income|transfer|exchange|adjustment):.+$/.test(cursor[2])) throw new RequestError("request");
      return read(actor, cursor, filters);
    },
    async expenseHistory(after: string | null = null, filters: Partial<ExpenseHistoryFilters> = {}): Promise<ExpenseHistoryPage> {
      const actor = await requireActiveMembership(db, identity);
      const { status } = filters;
      if (status && status !== "paid" && status !== "voided") throw new RequestError("request");
      const legacyCursor = parseCursor(after);
      const cursor: Cursor | null = legacyCursor && [legacyCursor[0], legacyCursor[1], `expense:${legacyCursor[2]}`];
      const page = await read(actor, cursor, { ...filters, type: "expense", status: status === "paid" ? "active" : status }, true);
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
