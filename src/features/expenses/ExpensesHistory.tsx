import type { Expense, ExpenseHistoryFilters, Language } from "../../../shared/expenses.ts";
import { api } from "../../lib/api.ts";
import { copy } from "../../i18n/copy.ts";
import { TransactionRowActions } from "../transactions/TransactionRowActions.tsx";
import { HistoryFilters } from "../transactions/HistoryFilters.tsx";
import { HistoryResults, HistoryRows, type HistoryRow } from "../transactions/HistoryLedger.tsx";
import { useHistory, type HistoryPage } from "../transactions/useHistory.ts";

const emptyFilters: ExpenseHistoryFilters = { note: "", category: "", month: "", recorder: "", status: "" };
type ExpenseHistoryRow = Extract<HistoryRow, { type: "expense" }> & { source: Expense };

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

export function ExpensesHistory({ lang, version, canManage, onOpen, onEdit, onChanged }: {
  lang: Language; version: number; canManage: boolean; onOpen: (id: string) => void; onEdit: (id: string) => void; onChanged: () => void;
}) {
  const t = copy[lang];
  const history = useHistory(loadExpenseHistory, emptyFilters, version);
  return <section aria-label={t.expenses} className="grid min-w-0 grid-cols-1 gap-5 sm:gap-6">
    <HistoryFilters type="expense" lang={lang} filters={history.filters} options={history.options} onChange={history.changeFilter} />
    <HistoryResults history={history} lang={lang} type="expense" renderRows={rows =>
      <HistoryRows rows={rows} lang={lang} type="expense" onOpen={row => onOpen(row.source.id)}
        renderActions={canManage ? ({ source }) => <TransactionRowActions record={{ type: "expense", source }} lang={lang} onEdit={() => onEdit(source.id)} onChanged={onChanged} /> : undefined} />}
    />
  </section>;
}
