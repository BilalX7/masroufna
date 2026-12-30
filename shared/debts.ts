import { dateToday, isCalendarDate } from "./calendar.ts";
import type { Currency } from "./expenses.ts";
import { parseAmount } from "./money.ts";

export const debtsPath = "/api/debts";
export const debtSubmissionsPath = `${debtsPath}/submissions/`;
export const debtRepaymentsPath = (debtId: string) => `${debtsPath}/${debtId}/repayments`;
export const debtRepaymentRoute = /^\/api\/debts\/([^/]+)\/repayments(?:\/submissions\/([^/]+))?$/;
export const isDebtsPath = (path: string) => path === debtsPath || path.startsWith(debtSubmissionsPath) || debtRepaymentRoute.test(path);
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
export type DebtRepayment = DebtRepaymentInput & { id: string };

export type Debt = Omit<DebtInput, "amount" | "dueDate"> & {
  id: string;
  agreedAmount: string;
  remainingBalance: string;
  dueDate: string | null;
  repayments: DebtRepayment[];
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
