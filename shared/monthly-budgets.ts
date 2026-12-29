export const monthlyBudgetsPath = "/api/monthly-budgets";

export type MonthlyBudget = {
  overallLimit: string | null;
  revision: number;
};
