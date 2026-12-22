import type { Currency, Member } from "./expenses.ts";
import type { WalletLink, WalletAssignment, ProjectedWalletBalance } from "./wallets.ts";

export const incomePath = "/api/income";
export const incomeNoteMaxLength = 300;

export const incomeCategories = {
  "income-salary": { en: "Salary", ar: "الراتب" },
  "income-freelance": { en: "Freelance", ar: "عمل حر" },
  "income-business": { en: "Business", ar: "أعمال تجارية" },
  "income-rental": { en: "Rental Income", ar: "دخل الإيجار" },
  "income-gifts-support": { en: "Gifts & Family Support", ar: "هدايا ودعم عائلي" },
  "income-investment": { en: "Investment Income", ar: "دخل الاستثمارات" },
  "income-other": { en: "Other", ar: "أخرى" },
} as const;

export const uncategorizedIncomeCategory = "income-uncategorized";

export const incomeCategoryLabels = {
  ...incomeCategories,
  [uncategorizedIncomeCategory]: { en: "Uncategorized", ar: "غير مصنّف" },
} as const;

export type KnownIncomeCategoryLabel = keyof typeof incomeCategoryLabels;

export type Income = {
  id: string;
  category: string;
  originalAmount: string;
  currency: Currency;
  receivedOn: string;
  note: string | null;
  recorder: Member;
  rate: string | null;
  usdEquivalent: string;
  wallet?: WalletLink;
};

export type IncomeInput = {
  amount: string;
  category: string;
  receivedOn: string;
  note?: string;
} & WalletAssignment & ({ currency: "USD"; rate?: never } | { currency: "LBP"; rate: string });

export type IncomeCorrection = {
  id: string;
  correctedBy: Member;
  correctedAt: string;
  previousValues: Partial<Pick<Income, "category" | "rate" | "receivedOn" | "note"> & {
    original: Pick<Income, "originalAmount" | "currency">;
    wallet: WalletLink | null;
  }>;
};

export type IncomeDetails = Income & { revision: number; corrections: IncomeCorrection[] };
export type IncomeCorrectionInput = IncomeInput & { revision: number; confirmedBalances?: ProjectedWalletBalance[] };
export type IncomeMutation = Income & { restoredWallets?: string[] };
export type IncomeDeletion = { deleted: true; restoredWallets?: string[] };
