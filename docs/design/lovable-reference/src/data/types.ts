import type { Currency } from "@/lib/money";

export type MemberId = "p1" | "p2";
export type ExpenseStatus = "paid" | "voided";

export interface Expense {
  id: string;
  /** Date paid, yyyy-mm-dd. The expense counts in this month. */
  date: string;
  categoryId: string;
  note: string;
  usd: number;
  lbp: number;
  rate: number;
  originalCurrency: Currency;
  recordedBy: MemberId;
  status: ExpenseStatus;
  receiptId?: string;
}

export type ExpenseInput = Omit<Expense, "id" | "status">;

export interface Member { id: MemberId; name: string; nameAr: string; initials: string }

export interface Goal {
  id: string; en: string; ar: string; icon: string;
  targetUsd: number; savedUsd: number; monthlyUsd: number;
}

export type DebtDirection = "owe" | "owed";
export interface Debt {
  id: string; direction: DebtDirection; partyEn: string; partyAr: string;
  noteEn: string; noteAr: string;
  totalUsd: number; paidUsd: number; dueDate: string;
}

export interface ReceiptExtraction {
  merchant: string; usd: number; lbp: number; currency: Currency; date: string; categoryId: string; confidence: number;
}
