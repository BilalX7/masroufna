import { parseAmount } from "./money.ts";

export const monthlyBudgetsPath = "/api/monthly-budgets";

export type MonthlyBudget = {
  overallLimit: string | null;
  categoryLimits: Record<string, string>;
  revision: number;
};

export function hasBudgetLimits(budget: MonthlyBudget) {
  return budget.overallLimit !== null || Object.keys(budget.categoryLimits).length > 0;
}

// A blank input clears the limit. Invalid input is distinct from a clear.
export function parseOverallBudgetLimit(value: unknown): string | null | undefined {
  if (typeof value !== "string" || value.length > 64) return undefined;
  return value.trim() === "" ? null : parseAmount(value) ?? undefined;
}
