import { Pencil, Plus } from "lucide-react";
import type { MouseEventHandler } from "react";
import type { Language } from "../shared/expenses.ts";
import type { IncomeHistoryFilters, IncomeTransaction } from "../shared/transactions.ts";
import { api } from "./api.ts";
import { Button } from "./components/ui.tsx";
import { copy } from "./copy.ts";
import { DeleteIncomeAction } from "./DeleteIncomeAction.tsx";
import { HistoryFilters } from "./HistoryFilters.tsx";
import { HistoryResults, HistoryRows } from "./HistoryLedger.tsx";
import { useHistory, type HistoryPage } from "./useHistory.ts";

const emptyFilters: IncomeHistoryFilters = { note: "", category: "", month: "", recorder: "" };

async function loadIncomeHistory(after: string | null, filters: IncomeHistoryFilters, signal: AbortSignal): Promise<HistoryPage<IncomeTransaction>> {
  const result = await api.transactionHistory(after, { ...filters, type: "income" }, signal);
  return {
    rows: result.transactions.filter(entry => entry.type === "income"),
    months: result.months, recorders: result.recorders, nextCursor: result.nextCursor,
    summary: { matchCount: result.summary.matchCount, ...result.summary.received },
  };
}

export function IncomeHistory({ lang, version, canManage, onOpen, onEdit, onAdd }: {
  lang: Language; version: number; canManage: boolean;
  onOpen: (id: string) => void; onEdit: (id: string) => void; onAdd: MouseEventHandler<HTMLButtonElement>;
}) {
  const t = copy[lang];
  const history = useHistory(loadIncomeHistory, emptyFilters, version);
  return <section aria-labelledby="income-title" className="grid min-w-0 grid-cols-1 gap-5 sm:gap-6">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 id="income-title" className="text-3xl font-bold tracking-tight sm:text-4xl">{t.income}</h1>
        <p className="mt-1 text-muted-foreground">{t.incomeHistorySubtitle}</p>
      </div>
      {canManage && <Button className="rounded-full motion-safe:transition-transform motion-safe:active:scale-95" aria-haspopup="dialog" onClick={onAdd}><Plus size={18} strokeWidth={1.8} aria-hidden />{t.addIncome}</Button>}
    </header>
    <HistoryFilters type="income" lang={lang} filters={history.filters} options={history.options} onChange={history.changeFilter} />
    <HistoryResults history={history} lang={lang} type="income" renderRows={rows =>
      <HistoryRows rows={rows} lang={lang} type="income" onOpen={row => onOpen(row.source.id)}
        renderActions={canManage ? row => <>
          <Button variant="ghost" className="size-11 p-0 motion-safe:transition-transform motion-safe:active:scale-95" aria-label={t.editIncomeAction} title={t.editIncomeAction} aria-haspopup="dialog"
            onClick={() => onEdit(row.source.id)}><Pencil size={17} strokeWidth={1.8} aria-hidden /></Button>
          <DeleteIncomeAction income={row.source} revision={row.revision} lang={lang} iconOnly onDeleted={history.loadPage} onRefresh={history.loadPage} />
        </> : undefined} />}
    />
  </section>;
}
