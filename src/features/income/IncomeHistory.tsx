import type { Language } from "../../../shared/expenses.ts";
import type { IncomeHistoryFilters, IncomeTransaction } from "../../../shared/transactions.ts";
import { api } from "../../lib/api.ts";
import { copy } from "../../i18n/copy.ts";
import { TransactionRowActions } from "../transactions/TransactionRowActions.tsx";
import { HistoryFilters } from "../transactions/HistoryFilters.tsx";
import { HistoryResults, HistoryRows } from "../transactions/HistoryLedger.tsx";
import { useHistory, type HistoryPage } from "../transactions/useHistory.ts";

const emptyFilters: IncomeHistoryFilters = { note: "", category: "", month: "", recorder: "" };

async function loadIncomeHistory(after: string | null, filters: IncomeHistoryFilters, signal: AbortSignal): Promise<HistoryPage<IncomeTransaction>> {
  const result = await api.transactionHistory(after, { ...filters, type: "income" }, signal);
  return {
    rows: result.transactions.filter(entry => entry.type === "income"),
    months: result.months, recorders: result.recorders, nextCursor: result.nextCursor,
    summary: { matchCount: result.summary.matchCount, ...result.summary.received },
  };
}

export function IncomeHistory({ lang, version, canManage, onOpen, onEdit, onChanged }: {
  lang: Language; version: number; canManage: boolean;
  onOpen: (id: string) => void; onEdit: (id: string) => void; onChanged: () => void;
}) {
  const t = copy[lang];
  const history = useHistory(loadIncomeHistory, emptyFilters, version);
  return <section aria-label={t.income} className="grid min-w-0 grid-cols-1 gap-5 sm:gap-6">
    <HistoryFilters type="income" lang={lang} filters={history.filters} options={history.options} onChange={history.changeFilter} />
    <HistoryResults history={history} lang={lang} type="income" renderRows={rows =>
      <HistoryRows rows={rows} lang={lang} type="income" onOpen={row => onOpen(row.source.id)}
        renderActions={canManage ? row => <TransactionRowActions record={row} lang={lang} onEdit={() => onEdit(row.source.id)} onChanged={onChanged} /> : undefined} />}
    />
  </section>;
}
