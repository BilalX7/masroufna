import { dateToday, isCalendarDate } from "./calendar.ts";
import type { Currency, Member } from "./expenses.ts";
import { nativeMinorUnits, parseAmount } from "./money.ts";

export const debtsPath = "/api/debts";
export const openDebtCountPath = `${debtsPath}/open-count`;
export type OpenDebtCount = { workspaceId: string; count: number };
export const debtSubmissionsPath = `${debtsPath}/submissions/`;
export const debtPath = (debtId: string) => `${debtsPath}/${debtId}`;
export const debtRepaymentsPath = (debtId: string) => `${debtPath(debtId)}/repayments`;
export const debtDetailsRoute = /^\/api\/debts\/([^/]+)(?:\/corrections\/submissions\/([^/]+))?$/;
export const debtRepaymentRoute = /^\/api\/debts\/([^/]+)\/repayments(?:\/submissions\/([^/]+)|\/([^/]+))?$/;
export const isDebtsPath = (path: string) => path === debtsPath || path === openDebtCountPath || path.startsWith(debtSubmissionsPath) || debtDetailsRoute.test(path) || debtRepaymentRoute.test(path);
export const debtDirections = ["we-owe", "owed-to-us"] as const;
export const maxDebtPartyLength = 120;

export type DebtDirection = typeof debtDirections[number];
export type DebtInput = {
  otherParty: string;
  direction: DebtDirection;
  amount: string;
  currency: Currency;
  dueDate?: string | null;
};

export type DebtRepaymentInput = { amount: string; repaidOn: string };
export type DebtCorrection<Values> = { id: string; correctedAt: string; correctedBy: Member; previousValues: Values };
type OriginalAmount = { amount: string; currency: Currency };
export type DebtPreviousValues = Partial<Pick<DebtInput, "otherParty" | "direction" | "dueDate"> & { original: OriginalAmount }>;
export type RepaymentPreviousValues = Partial<Pick<DebtRepaymentInput, "repaidOn"> & { original: OriginalAmount }>;

export type DebtRepayment = DebtRepaymentInput & {
  id: string;
  revision: number;
  corrections: DebtCorrection<RepaymentPreviousValues>[];
};

export type Debt = Omit<DebtInput, "amount" | "dueDate"> & {
  id: string;
  agreedAmount: string;
  remainingBalance: string;
  dueDate: string | null;
  repayments: DebtRepayment[];
  revision: number;
  corrections: DebtCorrection<DebtPreviousValues>[];
};

export function validateDebtInput(input: unknown) {
  const fields = (input && typeof input === "object" ? input : {}) as Partial<Record<keyof DebtInput, unknown>>;
  const otherParty = typeof fields.otherParty === "string" ? fields.otherParty.trim() : "";
  if (!otherParty || otherParty.length > maxDebtPartyLength) return { error: "debt-other-party" } as const;
  const { currency, dueDate } = fields;
  const direction = debtDirections.find(choice => choice === fields.direction);
  if (!direction) return { error: "debt-direction" } as const;
  if (currency !== "USD" && currency !== "LBP") return { error: "currency" } as const;
  const amount = parseAmount(fields.amount);
  if (amount === null) return { error: "amount" } as const;
  if (dueDate != null && !isCalendarDate(dueDate)) return { error: "debt-due-date" } as const;
  return { value: { otherParty, direction, currency, amount, dueDate: dueDate ?? null } } as const;
}

export function validateDebtRepayment(input: unknown, today = dateToday()) {
  const fields = (input && typeof input === "object" ? input : {}) as Partial<Record<keyof DebtRepaymentInput, unknown>>;
  const amount = parseAmount(fields.amount);
  if (amount === null) return { error: "amount" } as const;
  const { repaidOn } = fields;
  if (!isCalendarDate(repaidOn) || repaidOn > today) return { error: "debt-repayment-date" } as const;
  return { value: { amount, repaidOn } } as const;
}

export function exceedsDebtRepaymentLimit(amount: string, debt: Debt, repayment?: DebtRepayment) {
  return nativeMinorUnits(amount) > nativeMinorUnits(debt.remainingBalance) + nativeMinorUnits(repayment?.amount ?? "0");
}

export type DebtDeletionReview = { revision: number; repaymentSnapshot: string };
export type RepaymentDeletionReview = { revision: number; debtRevision: number };

export function debtDeletionReview(debt: Debt): DebtDeletionReview {
  // Match the database order so the same reviewed repayments serialize identically in both places.
  const repayments = [...debt.repayments].sort(({ id: left }, { id: right }) => left === right ? 0 : left < right ? -1 : 1);
  return { revision: debt.revision, repaymentSnapshot: JSON.stringify(repayments.map(({ id, revision }) => [id, revision])) };
}

export function repaymentDeletionReview(debt: Debt, repayment: DebtRepayment): RepaymentDeletionReview {
  return { revision: repayment.revision, debtRevision: debt.revision };
}
