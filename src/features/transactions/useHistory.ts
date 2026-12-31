import { useEffect, useRef, useState } from "react";
import type { Member } from "../../../shared/expenses.ts";
import type { TransactionHistoryPage, TransactionType, TransactionWalletOption } from "../../../shared/transactions.ts";
import { failureCode } from "../../lib/api.ts";
import { useWorkspaceCategories } from "../categories/WorkspaceCategories.tsx";
import { uncategorizedIncomeCategory } from "../../../shared/income.ts";

export type HistoryOptions = { months: string[]; recorders: Member[]; wallets?: TransactionWalletOption[] };
export type HistoryView = TransactionType | "all";
export type HistoryTotals = { matchCount: number } & TransactionHistoryPage["summary"]["received"];
export type HistorySummary = HistoryTotals | TransactionHistoryPage["summary"];
export type HistoryPage<Row> = HistoryOptions & {
  rows: Row[];
  nextCursor: string | null;
  summary: HistorySummary;
};

type HistoryRequest<Filters> = { after: string | null; filters: Filters; delay: number };
type HistoryError = { code: unknown; after: string | null };
const searchDelay = 180;

export type HistoryResultsState<Row> = {
  page: HistoryPage<Row> | null;
  error: HistoryError | null;
  pending: boolean;
  filtered: boolean;
  clearFilters: () => void;
  loadPage: (after?: string | null) => void;
};

export function useHistory<Row extends { id: string }, Filters extends Record<string, string>>(
  load: (after: string | null, filters: Filters, signal: AbortSignal) => Promise<HistoryPage<Row>>,
  emptyFilters: Filters,
  version: number,
) {
  const { data: catalog, refresh } = useWorkspaceCategories();
  const [filters, setFilters] = useState(emptyFilters);
  const [options, setOptions] = useState<HistoryOptions>({ months: [], recorders: [] });
  const [page, setPage] = useState<HistoryPage<Row> | null>(null);
  const [error, setError] = useState<HistoryError | null>(null);
  const [request, setRequest] = useState<HistoryRequest<Filters> | null>(null);
  const currentRequest = useRef<HistoryRequest<Filters> | null>(null);

  function startRequest(next: HistoryRequest<Filters>) {
    currentRequest.current = next;
    setError(null);
    setRequest(next);
  }

  function loadPage(after: string | null = null) {
    startRequest({ after, filters, delay: 0 });
  }

  function changeFilters(next: Filters, delay = 0) {
    setFilters(next);
    setPage(null);
    startRequest({ after: null, filters: next, delay });
  }

  function changeFilter(field: keyof Filters, value: string) {
    changeFilters({ ...filters, [field]: value }, field === "note" ? searchDelay : 0);
  }

  useEffect(() => loadPage(), [version]);

  useEffect(() => {
    if (catalog && filters.category && filters.category !== uncategorizedIncomeCategory && !catalog.categories.some(category => category.id === filters.category)) {
      changeFilter("category", "");
    }
  }, [catalog, filters.category]);

  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    const { signal } = controller;
    const isCurrent = () => !signal.aborted && currentRequest.current === request;
    const handle = window.setTimeout(() => {
      refresh();
      load(request.after, request.filters, signal).then(result => {
        if (!isCurrent()) return;
        setOptions(previous => ({
          months: result.months,
          wallets: result.wallets,
          recorders: result.recorders.some(recorder => recorder.id === request.filters.recorder)
            ? result.recorders
            : [...result.recorders, ...previous.recorders.filter(recorder => recorder.id === request.filters.recorder)],
        }));
        setPage(previous => {
          if (!request.after || !previous) return result;
          const loadedIds = new Set(previous.rows.map(row => row.id));
          return { ...result, rows: [...previous.rows, ...result.rows.filter(row => !loadedIds.has(row.id))] };
        });
        currentRequest.current = null;
        setRequest(null);
      }, failure => {
        if (!isCurrent()) return;
        setError({ code: failureCode(failure), after: request.after });
        currentRequest.current = null;
        setRequest(null);
      });
    }, request.delay);
    return () => {
      window.clearTimeout(handle);
      controller.abort();
    };
  }, [request, load, refresh]);

  return {
    filters, options, page, error, pending: request !== null,
    filtered: Object.values(filters).some(value => value.trim()),
    loadPage, changeFilter, clearFilters: () => changeFilters(emptyFilters),
  };
}
