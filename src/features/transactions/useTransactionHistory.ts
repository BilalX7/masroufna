import { useCallback } from "react";
import type { Transaction, TransactionHistoryFilters } from "../../../shared/transactions.ts";
import { api } from "../../lib/api.ts";
import { useHistory, type HistoryPage } from "./useHistory.ts";

const emptyFilters: TransactionHistoryFilters = { note: "", category: "", month: "", recorder: "", status: "", type: "", wallet: "" };

export function useTransactionHistory(version: number, walletId?: string) {
  const load = useCallback(async (after: string | null, filters: TransactionHistoryFilters, signal: AbortSignal): Promise<HistoryPage<Transaction>> => {
    const { transactions, ...page } = await api.transactionHistory(after, walletId ? { ...filters, wallet: walletId } : filters, signal);
    return { ...page, rows: transactions };
  }, [walletId]);
  return useHistory(load, emptyFilters, version);
}
