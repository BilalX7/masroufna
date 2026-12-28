import type { Category, Currency, Expense, ExpenseHistoryFilters, ExpenseVoid, Member } from "./expenses.ts";
import type { Income } from "./income.ts";
import type { Transfer, WalletMovementKind } from "./transfers.ts";
import type { Adjustment } from "./adjustments.ts";

export const transactionsPath = "/api/transactions";
export type TransactionType = "income" | "expense";
export type TransactionKind = TransactionType | WalletMovementKind | "adjustment";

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
  category: Income["category"];
  voided: null;
  source: Income;
};

export type TransferTransaction = Omit<TransactionFields, "usdEquivalent" | "rate"> & {
  id: `${WalletMovementKind}:${string}`;
  type: WalletMovementKind;
  category: null;
  voided: null;
  rate: string | null;
  usdEquivalent: null;
  source: Transfer;
};

export type AdjustmentTransaction = Omit<TransferTransaction, "id" | "type" | "source"> & {
  id: `adjustment:${string}`;
  type: "adjustment";
  source: Adjustment;
};

export type Transaction = ExpenseTransaction | IncomeTransaction | TransferTransaction | AdjustmentTransaction;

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
    cashFlowMatchCount?: number;
    received: ConvertedTotals;
    spent: ConvertedTotals;
    netCashFlow: string;
  };
  months: string[];
  recorders: Member[];
};
