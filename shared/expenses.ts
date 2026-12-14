import type { PilotInviteError } from "./pilot-invitations.ts";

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

export const suggestedRate = "90000";
export const expenseNoteMaxLength = 300;
export const hostedAppPath = "/app";
export const firstMonth = "0001-01";
export const lastMonth = "9999-12";

export const isHostedAppPath = (pathname: string) => pathname === hostedAppPath || pathname === `${hostedAppPath}/`;

export function isMonth(value: unknown): value is string {
  return typeof value === "string" && /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export type Category = keyof typeof categories;
export type Currency = "USD" | "LBP";
export type Language = "en" | "ar";
export type Member = { id: string; name: string; nameAr: string };
export type Parent = Member;
export type WorkspaceRole = "owner" | "editor" | "viewer";

export function canManageExpenses(role: WorkspaceRole): boolean {
  return role === "owner" || role === "editor";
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

export type ExpenseInput = {
  amount: string;
  currency: Currency;
  rate?: string;
  category: Category;
  payerId: string;
  paidOn: string;
  billingFrom?: string;
  billingThrough?: string;
  note?: string | null;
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

export type ErrorCode = "sign-in" | "forbidden" | "not-found" | "amount" | "currency" |
  "rate" | "category" | "payer" | "payment-date" | "billing-months" | "note" | "month" | "request" | "unavailable" | "conflict" |
  "voided" | PilotInviteError;
