import type { Language } from "../shared/expenses.ts";
import type { Transaction, TransactionHistoryFilters, TransactionType } from "../shared/transactions.ts";
import { api } from "./api.ts";
import { copy } from "./copy.ts";
import { HistoryFilters } from "./HistoryFilters.tsx";
import { HistoryResults, HistoryRows } from "./HistoryLedger.tsx";
import { TransactionRowActions } from "./TransactionRowActions.tsx";
import { useHistory, type HistoryPage } from "./useHistory.ts";

type AllFilters = Omit<TransactionHistoryFilters, "type">;
const emptyFilters: AllFilters = { note: "", category: "", month: "", recorder: "", status: "" };

async function loadTransactions(after: string | null, filters: AllFilters, signal: AbortSignal): Promise<HistoryPage<Transaction>> {
  const { transactions, months, recorders, nextCursor, summary } = await api.transactionHistory(after, filters, signal);
  return { rows: transactions, months, recorders, nextCursor, summary };
}

export function AllTransactionsHistory({ lang, version, canManage, onOpen, onEdit, onChanged }: {
  lang: Language; version: number; canManage: boolean;
  onOpen: (type: TransactionType, id: string) => void; onEdit: (type: TransactionType, id: string) => void; onChanged: () => void;
}) {
  const history = useHistory(loadTransactions, emptyFilters, version);
  return <section aria-label={copy[lang].allTransactionsTab} className="grid min-w-0 grid-cols-1 gap-5 sm:gap-6">
    <HistoryFilters type="all" lang={lang} filters={history.filters} options={history.options} onChange={history.changeFilter} />
    <HistoryResults history={history} lang={lang} type="all" renderRows={rows =>
      <HistoryRows rows={rows} lang={lang} type="all" onOpen={row => onOpen(row.type, row.source.id)}
        renderActions={canManage ? row => <TransactionRowActions record={row} lang={lang} onEdit={() => onEdit(row.type, row.source.id)} onChanged={onChanged} /> : undefined} />}
    />
  </section>;
}
