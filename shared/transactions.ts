import type { Category, Currency, Expense, ExpenseHistoryFilters, ExpenseVoid, Member } from "./expenses.ts";
import type { Income, RecordedIncomeCategory } from "./income.ts";

export const transactionsPath = "/api/transactions";
export type TransactionType = "income" | "expense";

type TransactionFields = {
  effectiveDate: string;
  createdAt: string;
  revision: number;
  originalAmount: string;
  currency: Currency;
  rate: string | null;
  usdEquivalent: string;
  note: string | null;
  recorder: Member;
};

export type ExpenseTransaction = TransactionFields & {
  id: `expense:${string}`;
  type: "expense";
  category: Category;
  voided: ExpenseVoid | null;
  source: Expense;
};

export type IncomeTransaction = TransactionFields & {
  id: `income:${string}`;
  type: "income";
  category: RecordedIncomeCategory;
  voided: null;
  source: Income;
};

export type Transaction = ExpenseTransaction | IncomeTransaction;

export type TransactionHistoryFilters = ExpenseHistoryFilters & {
  type: string;
};

export type IncomeHistoryFilters = Omit<ExpenseHistoryFilters, "status">;

type ConvertedTotals = {
  convertedTotal: string;
  originalTotals: Record<Currency, string>;
};

export type TransactionHistoryPage = {
  transactions: Transaction[];
  nextCursor: string | null;
  summary: {
    matchCount: number;
    received: ConvertedTotals;
    spent: ConvertedTotals;
    netCashFlow: string;
  };
  months: string[];
  recorders: Member[];
};
