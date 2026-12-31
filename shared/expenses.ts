import type { WalletLink, WalletAssignment, ProjectedWalletBalance } from "./wallets.ts";
import { isCalendarDate } from "./calendar.ts";

export const categories = {
  electricity: { en: "Electricity (EDL)", ar: "كهرباء لبنان" },
  water: { en: "Water", ar: "المياه" },
  internet: { en: "Internet", ar: "الإنترنت" },
  rent: { en: "Rent", ar: "الإيجار" },
  "school-fees": { en: "School fees", ar: "الأقساط المدرسية" },
  "school-bus": { en: "School bus", ar: "باص المدرسة" },
  tutoring: { en: "Tutoring", ar: "دروس خصوصية" },
  fuel: { en: "Fuel", ar: "الوقود" },
  groceries: { en: "Groceries", ar: "مشتريات البقالة" },
  "eating-out": { en: "Eating out", ar: "أكل برا البيت" },
  health: { en: "Health", ar: "الصحة" },
  education: { en: "Education", ar: "التعليم" },
  clothing: { en: "Clothing", ar: "الملابس" },
  home: { en: "Home & Furniture", ar: "البيت والأثاث" },
  family: { en: "Family & Gifts", ar: "العائلة والهدايا" },
  savings: { en: "Savings", ar: "الادّخار" },
  other: { en: "Other", ar: "أخرى" },
} as const;

export const expenseNoteMaxLength = 300;
export const hostedAppPath = "/app";
export const firstMonth = "0001-01";
export const lastMonth = "9999-12";

export const isHostedAppPath = (pathname: string) => pathname === hostedAppPath || pathname.startsWith(`${hostedAppPath}/`);

export function isMonth(value: unknown): value is string {
  return typeof value === "string" && /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export type StarterExpenseCategory = keyof typeof categories;
export type Category = string;
export type Currency = "USD" | "LBP";
export type Language = "en" | "ar";
export type Member = { id: string; name: string; nameAr: string };
export type Parent = Member;
export type WorkspaceRole = "owner" | "editor" | "viewer";

export const expenseWriterRoles = ["owner", "editor"] as const satisfies readonly WorkspaceRole[];

export function canManageExpenses(role: WorkspaceRole): boolean {
  return expenseWriterRoles.some(writerRole => role === writerRole);
}
export type BillingMonths = { from: string; through: string };

export type ExpenseVoid = { voidedBy: Parent; voidedAt: string; reason: string };

export type Expense = {
  id: string;
  revision: number;
  category: Category;
  recorder: Parent;
  billingMonths: BillingMonths | null;
  note: string | null;
  voided: ExpenseVoid | null;
  payment: {
    id: string;
    payer: Parent;
    paidOn: string;
    originalAmount: string;
    currency: Currency;
    rate: string | null;
    usdEquivalent: string;
    wallet?: WalletLink;
  };
};

export type Correction = {
  id: string;
  correctedBy: Parent;
  correctedAt: string;
  previousValues: Partial<{
    category: Category;
    paidOn: string;
    payer: Parent;
    original: { amount: string; currency: Currency };
    rate: string | null;
    billingMonths: BillingMonths | null;
    note: string | null;
    wallet: WalletLink | null;
  }>;
};

export type ExpenseDetails = Expense & { corrections: Correction[] };

export type ExpenseHistoryFilters = {
  note: string;
  category: string;
  month: string;
  recorder: string;
  status: string;
};

export type ExpenseHistoryPage = {
  expenses: Expense[];
  nextCursor: string | null;
  summary: { matchCount: number; convertedTotal: string; originalTotals: Record<Currency, string> };
  paymentMonths: string[];
  recorders: Parent[];
};

export type MonthReview = {
  convertedTotal: string;
  originalTotals: Record<Currency, string>;
  byCategory: { category: Category; convertedTotal: string }[];
  expenses: Expense[];
  voidedExpenses: Expense[];
};

export type ExpenseMutation = Expense & { restoredWallets?: string[] };

export function isAllowedPaymentDate(value: unknown, today: string, currency: Currency, current?: Pick<Expense["payment"], "paidOn" | "currency">, walletId?: unknown): value is string {
  return isCalendarDate(value) && (value <= today || (value === current?.paidOn && currency === current.currency && walletId === undefined));
}

export type ExpenseInput = WalletAssignment & {
  amount: string;
  currency: Currency;
  rate?: string;
  category: Category;
  payerId: string;
  paidOn: string;
  billingFrom?: string;
  billingThrough?: string;
  note?: string | null;
  confirmedBalances?: ProjectedWalletBalance[];
};

export type CorrectionInput = ExpenseInput & { revision: number };

export type SignedInSession = {
  // Keep the existing session field names for the signed-in Member and Payer options.
  parent: Member;
  parents: Member[];
  workspaceId: string;
  role: WorkspaceRole;
  localSignIn: boolean;
  audioTranscription?: boolean;
};

export type Session = SignedInSession | {
  parent: null;
  parents: Member[];
  localSignIn: boolean;
  audioTranscription?: never;
};
