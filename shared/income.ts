import type { Currency, Member } from "./expenses.ts";

export const incomePath = "/api/income";
export const incomeNoteMaxLength = 300;
export const suggestedIncomeRate = "90000";

export const incomeCategories = {
  "income-salary": { en: "Salary", ar: "الراتب" },
  "income-freelance": { en: "Freelance", ar: "عمل حر" },
  "income-business": { en: "Business", ar: "أعمال تجارية" },
  "income-rental": { en: "Rental Income", ar: "دخل الإيجار" },
  "income-gifts-support": { en: "Gifts & Family Support", ar: "هدايا ودعم عائلي" },
  "income-investment": { en: "Investment Income", ar: "دخل الاستثمارات" },
  "income-other": { en: "Other", ar: "أخرى" },
} as const;

export const incomeCategoryLabels = {
  ...incomeCategories,
  "income-uncategorized": { en: "Uncategorized", ar: "غير مصنّف" },
} as const;

export type IncomeCategory = keyof typeof incomeCategories;
export type RecordedIncomeCategory = keyof typeof incomeCategoryLabels;

export function isIncomeCategory(value: unknown): value is IncomeCategory {
  return typeof value === "string" && Object.hasOwn(incomeCategories, value);
}

export type Income = {
  id: string;
  category: RecordedIncomeCategory;
  originalAmount: string;
  currency: Currency;
  receivedOn: string;
  note: string | null;
  recorder: Member;
  rate: string | null;
  usdEquivalent: string;
};

export type IncomeInput = {
  amount: string;
  category: IncomeCategory;
  receivedOn: string;
  note?: string;
} & ({ currency: "USD"; rate?: never } | { currency: "LBP"; rate: string });

export type IncomeCorrection = {
  id: string;
  correctedBy: Member;
  correctedAt: string;
  previousValues: Partial<Pick<Income, "category" | "rate" | "receivedOn" | "note"> & {
    original: Pick<Income, "originalAmount" | "currency">;
  }>;
};

export type IncomeDetails = Income & { revision: number; corrections: IncomeCorrection[] };
export type IncomeCorrectionInput = IncomeInput & { revision: number };
