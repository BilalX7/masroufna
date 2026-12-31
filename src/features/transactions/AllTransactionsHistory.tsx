import type { Language } from "../../../shared/expenses.ts";
import type { TransactionKind } from "../../../shared/transactions.ts";
import { copy } from "../../i18n/copy.ts";
import { HistoryFilters } from "./HistoryFilters.tsx";
import { HistoryResults, HistoryRows } from "./HistoryLedger.tsx";
import { TransactionRowActions } from "./TransactionRowActions.tsx";
import { useTransactionHistory } from "./useTransactionHistory.ts";

export function AllTransactionsHistory({ lang, version, canManage, onOpen, onEdit, onChanged }: {
  lang: Language; version: number; canManage: boolean;
  onOpen: (type: TransactionKind, id: string) => void; onEdit: (type: TransactionKind, id: string) => void; onChanged: () => void;
}) {
  const history = useTransactionHistory(version);
  const archivedWallets = new Set(history.options.wallets?.filter(wallet => wallet.archived).map(wallet => wallet.id));
  return <section aria-label={copy[lang].allTransactionsTab} className="grid min-w-0 grid-cols-1 gap-5 sm:gap-6">
    <HistoryFilters type="all" lang={lang} filters={history.filters} options={history.options} onChange={history.changeFilter} />
    <HistoryResults history={history} lang={lang} type="all" renderRows={rows =>
      <HistoryRows rows={rows} lang={lang} type="all" archivedWallets={archivedWallets} onOpen={row => onOpen(row.type, row.source.id)}
        renderActions={canManage ? row => <TransactionRowActions record={row} lang={lang} onEdit={() => onEdit(row.type, row.source.id)} onChanged={onChanged} /> : undefined} />}
    />
  </section>;
}
