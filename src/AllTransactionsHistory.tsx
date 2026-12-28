import { Pencil } from "lucide-react";
import type { Language } from "../shared/expenses.ts";
import type { Transaction, TransactionHistoryFilters, TransactionKind } from "../shared/transactions.ts";
import { api } from "./api.ts";
import { copy } from "./copy.ts";
import { HistoryFilters } from "./HistoryFilters.tsx";
import { HistoryResults, HistoryRows } from "./HistoryLedger.tsx";
import { TransactionRowActions } from "./TransactionRowActions.tsx";
import { useHistory, type HistoryPage } from "./useHistory.ts";
import { Button } from "./components/ui.tsx";
import { DeleteTransferAction } from "./TransferScreen.tsx";
import { DeleteAdjustmentAction } from "./AdjustmentScreen.tsx";

type AllFilters = Omit<TransactionHistoryFilters, "type">;
const emptyFilters: AllFilters = { note: "", category: "", month: "", recorder: "", status: "" };

async function loadTransactions(after: string | null, filters: AllFilters, signal: AbortSignal): Promise<HistoryPage<Transaction>> {
  const { transactions, months, recorders, nextCursor, summary } = await api.transactionHistory(after, filters, signal);
  return { rows: transactions, months, recorders, nextCursor, summary };
}

export function AllTransactionsHistory({ lang, version, canManage, onOpen, onEdit, onChanged }: {
  lang: Language; version: number; canManage: boolean;
  onOpen: (type: TransactionKind, id: string) => void; onEdit: (type: TransactionKind, id: string) => void; onChanged: () => void;
}) {
  const t = copy[lang];
  const history = useHistory(loadTransactions, emptyFilters, version);
  return <section aria-label={copy[lang].allTransactionsTab} className="grid min-w-0 grid-cols-1 gap-5 sm:gap-6">
    <HistoryFilters type="all" lang={lang} filters={history.filters} options={history.options} onChange={history.changeFilter} />
    <HistoryResults history={history} lang={lang} type="all" renderRows={rows =>
      <HistoryRows rows={rows} lang={lang} type="all" onOpen={row => onOpen(row.type, row.source.id)}
        renderActions={canManage ? row => row.category === null ? <>
          <Button variant="ghost" className="size-11 p-0" aria-label={row.type === "adjustment" ? t.editAdjustment : row.type === "exchange" ? t.editExchange : t.editTransfer} onClick={() => onEdit(row.type, row.source.id)}><Pencil size={17} aria-hidden /></Button>
          {row.type === "adjustment" ? <DeleteAdjustmentAction entry={row.source} lang={lang} iconOnly onDeleted={onChanged} onRefresh={onChanged} /> :
            <DeleteTransferAction entry={row.source} lang={lang} iconOnly onDeleted={onChanged} onRefresh={onChanged} />}
        </> : <TransactionRowActions record={row} lang={lang} onEdit={() => onEdit(row.type, row.source.id)} onChanged={onChanged} /> : undefined} />}
    />
  </section>;
}
