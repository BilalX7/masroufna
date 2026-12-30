import { isCalendarDate } from "./calendar.ts";
import type { Currency } from "./expenses.ts";
import { parseAmount } from "./money.ts";

export const savingsGoalsPath = "/api/savings-goals";
export const savingsGoalPath = (id: string) => `${savingsGoalsPath}/${id}`;
export const isSavingsGoalsPath = (path: string) => path === savingsGoalsPath || path.startsWith(`${savingsGoalsPath}/`);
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
  revision: number;
};

export type SavingsGoals = {
  goals: SavingsGoal[];
  fundingCurrencies: Currency[];
  trackingActive: boolean;
};

export function validateSavingsGoal(input: unknown) {
  const fields = (input && typeof input === "object" ? input : {}) as Partial<Record<keyof SavingsGoalInput, unknown>>;
  const name = typeof fields.name === "string" ? fields.name.trim() : "";
  if (!name || name.length > maxGoalNameLength) return { error: "goal-name", field: "name" } as const;
  const { currency, deadline } = fields;
  if (currency !== "USD" && currency !== "LBP") return { error: "currency", field: "currency" } as const;
  const targetAmount = parseAmount(fields.targetAmount);
  if (targetAmount === null) return { error: "amount", field: "targetAmount" } as const;
  if (deadline != null && !isCalendarDate(deadline)) return { error: "goal-deadline", field: "deadline" } as const;
  return { value: { name, targetAmount, currency, deadline: deadline ?? null } } as const;
}
