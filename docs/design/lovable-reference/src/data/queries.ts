import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { debtService, expenseService, goalService } from "./services";
import type { Expense, ExpenseInput } from "./types";
import { monthKey } from "@/lib/dates";

export const useExpenses = () => useQuery({ queryKey: ["expenses"], queryFn: expenseService.list });
export const useGoals = () => useQuery({ queryKey: ["goals"], queryFn: goalService.list });
export const useDebts = () => useQuery({ queryKey: ["debts"], queryFn: debtService.list });

export function useExpenseMutations() {
  const qc = useQueryClient();
  const done = () => qc.invalidateQueries({ queryKey: ["expenses"] });
  return {
    create: useMutation({ mutationFn: (i: ExpenseInput) => expenseService.create(i), onSuccess: done }),
    update: useMutation({ mutationFn: (a: { id: string; patch: Partial<ExpenseInput> }) => expenseService.update(a.id, a.patch), onSuccess: done }),
    voidOne: useMutation({ mutationFn: (id: string) => expenseService.void(id), onSuccess: done }),
  };
}

/** Voided expenses never count in totals. */
export const counted = (list: Expense[]) => list.filter((e) => e.status === "paid");
export const inMonth = (list: Expense[], key: string) => list.filter((e) => monthKey(e.date) === key);
export const sumUsd = (list: Expense[]) => counted(list).reduce((s, e) => s + e.usd, 0);
export const sumLbp = (list: Expense[]) => counted(list).reduce((s, e) => s + e.lbp, 0);

export function byCategory(list: Expense[]) {
  const map = new Map<string, number>();
  for (const e of counted(list)) map.set(e.categoryId, (map.get(e.categoryId) ?? 0) + e.usd);
  return [...map.entries()].map(([id, usd]) => ({ id, usd })).sort((a, b) => b.usd - a.usd);
}

export function useGoalSave() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: goalService.save, onSuccess: () => qc.invalidateQueries({ queryKey: ["goals"] }) });
}
export function useDebtPayment() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (a: { id: string; usd: number }) => debtService.addPayment(a.id, a.usd), onSuccess: () => qc.invalidateQueries({ queryKey: ["debts"] }) });
}
