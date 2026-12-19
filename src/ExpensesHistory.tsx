import { Pencil } from "lucide-react";
import type { Expense, ExpenseHistoryFilters, Language } from "../shared/expenses.ts";
import { api } from "./api.ts";
import { Button } from "./components/ui.tsx";
import { copy } from "./copy.ts";
import { DeleteExpenseAction } from "./DeleteExpenseAction.tsx";
import { HistoryFilters } from "./HistoryFilters.tsx";
import { HistoryResults, HistoryRows, type HistoryRow } from "./HistoryLedger.tsx";
import { useHistory, type HistoryPage } from "./useHistory.ts";

const emptyFilters: ExpenseHistoryFilters = { note: "", category: "", month: "", recorder: "", status: "" };
type ExpenseHistoryRow = HistoryRow & { source: Expense };

async function loadExpenseHistory(after: string | null, filters: ExpenseHistoryFilters, signal: AbortSignal): Promise<HistoryPage<ExpenseHistoryRow>> {
  const { expenses, paymentMonths, recorders, summary, nextCursor } = await api.expenseHistory(after, filters, signal);
  return {
    rows: expenses.map(source => ({
      id: `expense:${source.id}`, type: "expense", effectiveDate: source.payment.paidOn,
      note: source.note, category: source.category, recorder: source.recorder, voided: source.voided,
      originalAmount: source.payment.originalAmount, currency: source.payment.currency, usdEquivalent: source.payment.usdEquivalent,
      source,
    })),
    months: paymentMonths, recorders, summary, nextCursor,
  };
}

export function ExpensesHistory({ lang, version, canManage, onOpen, onEdit }: {
  lang: Language; version: number; canManage: boolean; onOpen: (id: string) => void; onEdit: (id: string) => void;
}) {
  const t = copy[lang];
  const history = useHistory(loadExpenseHistory, emptyFilters, version);
  return <section aria-labelledby="history-title" className="grid min-w-0 grid-cols-1 gap-5 sm:gap-6">
    <header>
      <h1 id="history-title" className="text-3xl font-bold tracking-tight sm:text-4xl">{t.expenses}</h1>
      <p className="mt-1 text-muted-foreground">{t.historySubtitle}</p>
    </header>
    <HistoryFilters type="expense" lang={lang} filters={history.filters} options={history.options} onChange={history.changeFilter} />
    <HistoryResults history={history} lang={lang} type="expense" renderRows={rows =>
      <HistoryRows rows={rows} lang={lang} type="expense" onOpen={row => onOpen(row.source.id)}
        renderActions={canManage ? ({ source: expense }) => <>
          {!expense.voided && <Button variant="ghost" className="size-11 p-0 motion-safe:transition-transform motion-safe:active:scale-95" aria-label={t.editAction} title={t.editAction}
            onClick={() => onEdit(expense.id)}><Pencil size={17} strokeWidth={1.8} aria-hidden /></Button>}
          <DeleteExpenseAction expense={expense} lang={lang} iconOnly onDeleted={history.loadPage} onRefresh={history.loadPage} />
        </> : undefined} />}
    />
  </section>;
}
