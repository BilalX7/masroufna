import { isCalendarDate } from "./calendar.ts";
import type { Currency, Member } from "./expenses.ts";
import { parseAmount } from "./money.ts";

export const savingsGoalsPath = "/api/savings-goals";
export const savingsGoalPath = (id: string) => `${savingsGoalsPath}/${id}`;
export const isSavingsGoalsPath = (path: string) => path === savingsGoalsPath || path.startsWith(`${savingsGoalsPath}/`);
export const savingsContributionsPath = (id: string) => `${savingsGoalPath(id)}/contributions`;
export const maxGoalNameLength = 120;

export type SavingsGoalInput = {
  name: string;
  targetAmount: string;
  currency: Currency;
  deadline?: string | null;
};

export type SavingsGoal = SavingsGoalInput & {
  id: string;
  deadline: string | null;
  savedAmount: string;
  currencyLocked?: true;
  revision: number;
};

export type SavingsContributionInput = { walletId: string; amount: string; currency: Currency };
type ContributionWallet = { id: string; name: string };
export type SavingsContribution = {
  id: string;
  wallet: ContributionWallet;
  amount: string;
  currency: Currency;
  recordedAt: string;
  recordedBy: Member;
};
export type SavingsEarmark = { wallet: ContributionWallet; amount: string };
export type SavingsContributionReview = {
  currency: Currency;
  contributions: SavingsContribution[];
  earmarks: SavingsEarmark[];
  wallets: (ContributionWallet & { available: string })[];
};

export type SavingsGoals = {
  goals: SavingsGoal[];
  fundingCurrencies: Currency[];
  trackingActive: boolean;
};

export function validateSavingsContribution(input: unknown) {
  const fields = (input && typeof input === "object" ? input : {}) as Partial<Record<keyof SavingsContributionInput, unknown>>;
  const { walletId, currency } = fields;
  if (typeof walletId !== "string" || !walletId) return { error: "wallet-required" } as const;
  const amount = parseAmount(fields.amount);
  if (amount === null) return { error: "amount" } as const;
  if (currency !== "USD" && currency !== "LBP") return { error: "currency" } as const;
  return { value: { walletId, amount, currency } } as const;
}

export const goalFieldsByError = { "goal-name": "name", amount: "targetAmount", currency: "currency", "goal-deadline": "deadline" } as const;

export function validateSavingsGoal(input: unknown) {
  const fields = (input && typeof input === "object" ? input : {}) as Partial<Record<keyof SavingsGoalInput, unknown>>;
  const name = typeof fields.name === "string" ? fields.name.trim() : "";
  if (!name || name.length > maxGoalNameLength) return { error: "goal-name" } as const;
  const { currency, deadline } = fields;
  if (currency !== "USD" && currency !== "LBP") return { error: "currency" } as const;
  const targetAmount = parseAmount(fields.targetAmount);
  if (targetAmount === null) return { error: "amount" } as const;
  if (deadline != null && !isCalendarDate(deadline)) return { error: "goal-deadline" } as const;
  return { value: { name, targetAmount, currency, deadline: deadline ?? null } } as const;
}
