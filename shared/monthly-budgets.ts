import { parseAmount } from "./money.ts";

export const monthlyBudgetsPath = "/api/monthly-budgets";

export type BudgetLimits = {
  overallLimit: string | null;
  categoryLimits: Record<string, string>;
};

export type MonthlyBudget = BudgetLimits & {
  revision: number;
};

export type PreviousBudgetOffer =
  | { status: "ready"; sourceMonth: string; limits: BudgetLimits }
  | { status: "earliest" | "empty" | "planned" };

export function hasBudgetLimits(budget: BudgetLimits) {
  return budget.overallLimit !== null || Object.keys(budget.categoryLimits).length > 0;
}

// A blank input clears the limit. Invalid input is distinct from a clear.
export function parseBudgetLimit(value: unknown): string | null | undefined {
  if (typeof value !== "string" || value.length > 64) return undefined;
  return value.trim() === "" ? null : parseAmount(value) ?? undefined;
}
