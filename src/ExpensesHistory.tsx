import { AlertCircle, Pencil, Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import { categories, type Expense, type ExpenseHistoryFilters as Filters, type ExpenseHistoryPage, type Language } from "../shared/expenses.ts";
import { api, failureCode } from "./api.ts";
import { Amount } from "./components/Amount.tsx";
import { CategoryChip, CategoryIcon } from "./components/CategoryMark.tsx";
import { Button } from "./components/ui.tsx";
import { copy, errorMessage, historyResultCount, parentName, readableDate } from "./copy.ts";
import { DeleteExpenseAction } from "./DeleteExpenseAction.tsx";
import { ExpenseHistoryFilters } from "./ExpenseHistoryFilters.tsx";

const emptyFilters: Filters = { note: "", category: "", month: "", recorder: "", status: "" };
const searchDelay = 180;

type HistoryRequest = { after: string | null; filters: Filters; delay: number };

function HistoryAmounts({ payment, lang }: { payment: Expense["payment"]; lang: Language }) {
  const t = copy[lang];
  const isLbp = payment.currency === "LBP";
  return <span className="grid justify-items-start gap-0.5">
    <span>
      {isLbp && <span className="sr-only">{t.usdEquivalent} </span>}
      <Amount value={isLbp ? payment.usdEquivalent : payment.originalAmount} currency="USD"
        minimumFractionDigits={2} className="font-semibold" />
    </span>
    {isLbp && <span className="text-xs text-muted-foreground">
      <span className="sr-only">{t.original} </span>
      <Amount value={payment.originalAmount} currency="LBP" />
    </span>}
  </span>;
}

function HistoryDate({ value, lang }: { value: string; lang: Language }) {
  return <time dateTime={value} dir={lang === "ar" ? "rtl" : "ltr"} className="numerals inline-block">{readableDate(value, lang)}</time>;
}

function StatusBadge({ voided, lang }: { voided: boolean; lang: Language }) {
  return <span className="history-status inline-flex w-fit rounded-full px-2.5 py-1 text-xs font-medium" data-voided={voided}>
    {voided ? copy[lang].voidedStatus : copy[lang].paidStatus}
  </span>;
}

function HistorySummary({ summary, lang, onClear }: {
  summary: ExpenseHistoryPage["summary"]; lang: Language; onClear?: () => void;
}) {
  const t = copy[lang];
  return <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 text-sm text-muted-foreground">
    <div className="flex flex-wrap items-center gap-x-2">
      <p role="status">{historyResultCount(summary.matchCount, lang)}</p>
      {onClear && <Button variant="ghost" className="min-h-9 rounded-full px-3 text-primary" onClick={onClear}>{t.historyClearFilters}</Button>}
    </div>
    <dl className="ms-auto grid justify-items-end gap-0.5">
      <div className="flex items-baseline gap-2">
        <dt>{t.historyTotal}</dt>
        <dd><Amount value={summary.convertedTotal} currency="USD" minimumFractionDigits={2} className="text-base font-semibold text-foreground" /></dd>
      </div>
      <div className="flex flex-wrap items-baseline justify-end gap-x-2 text-xs">
        <dt>{t.paidByCurrency}</dt>
        <dd><Amount value={summary.originalTotals.USD} currency="USD" minimumFractionDigits={2} /> · <Amount value={summary.originalTotals.LBP} currency="LBP" /></dd>
      </div>
    </dl>
  </div>;
}

function HistoryRows({ expenses, lang, onOpen, writeActions }: {
  expenses: Expense[];
  lang: Language;
  onOpen: (id: string) => void;
  writeActions?: { onEdit: (id: string) => void; refresh: () => void };
}) {
  const t = copy[lang];
  const columns = [t.date, t.note, t.category, t.amount, t.recorder];
  if (writeActions) columns.push(t.expenseActions);
  function actions(expense: Expense) {
    if (!writeActions) return null;
    return <div className="flex items-center gap-0.5">
      {!expense.voided && <Button variant="ghost" className="size-11 p-0" aria-label={t.editAction} title={t.editAction}
        onClick={() => writeActions.onEdit(expense.id)}><Pencil size={17} aria-hidden /></Button>}
      <DeleteExpenseAction expense={expense} lang={lang} iconOnly onDeleted={writeActions.refresh} onRefresh={writeActions.refresh} />
    </div>;
  }
  return <div className="history-card">
    <div className="hidden overflow-x-auto md:block">
      <table aria-label={t.expenses} className="history-table w-full text-sm">
        <thead className="bg-muted text-xs text-muted-foreground">
          <tr>{columns.map(column => <th key={column} scope="col" className="py-3.5 font-medium">{column}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-border">
          {expenses.map(expense => {
            const { id, payment, note, category, recorder, voided } = expense;
            const label = note || categories[category][lang];
            return <tr key={id} className="history-entry hover:bg-muted/55" data-voided={Boolean(voided)}>
              <td className="whitespace-nowrap py-4"><HistoryDate value={payment.paidOn} lang={lang} /></td>
              <td className="max-w-56 py-4">
                {note ? <button type="button" className="history-label block w-full truncate rounded-sm text-start font-semibold hover:underline"
                  aria-label={`${t.details} · ${label}`} onClick={() => onOpen(id)}><bdi>{note}</bdi></button> : "—"}
                {voided && <span className="sr-only">{t.voidedStatus}</span>}
              </td>
              <td className="py-4">{note ? <CategoryChip category={category} lang={lang} /> :
                <button type="button" className="rounded-full hover:underline" aria-label={`${t.details} · ${label}`} onClick={() => onOpen(id)}>
                  <CategoryChip category={category} lang={lang} />
                </button>}
              </td>
              <td className="history-amount py-4"><HistoryAmounts payment={payment} lang={lang} /></td>
              <td className="whitespace-nowrap py-4">{parentName(recorder, lang)}</td>
              {writeActions && <td>{actions(expense)}</td>}
            </tr>;
          })}
        </tbody>
      </table>
    </div>
    <ul aria-label={t.expenses} className="divide-y divide-border md:hidden">
      {expenses.map(expense => {
        const { id, payment, note, category, recorder, voided } = expense;
        const label = note || categories[category][lang];
        return <li key={id} className="history-entry grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2.5 px-3 py-3" data-voided={Boolean(voided)}>
          <CategoryIcon category={category} className="size-9 rounded-xl" />
          <div className="grid min-w-0 gap-0.5">
            <button type="button" dir="auto" className="history-label truncate text-start font-semibold hover:underline"
              aria-label={`${t.details} · ${label}`} onClick={() => onOpen(id)}>{label}</button>
            {note && <span className="text-xs text-muted-foreground">{categories[category][lang]}</span>}
            <span className="text-xs text-muted-foreground">
              <HistoryDate value={payment.paidOn} lang={lang} /> · {parentName(recorder, lang)}
            </span>
          </div>
          <div className="grid justify-items-end gap-1 text-sm">
            <span className="history-amount text-end"><HistoryAmounts payment={payment} lang={lang} /></span>
            <StatusBadge voided={Boolean(voided)} lang={lang} />
            {actions(expense)}
          </div>
        </li>;
      })}
    </ul>
  </div>;
}

export function ExpensesHistory({ lang, version, canManage, onOpen, onEdit }: {
  lang: Language; version: number; canManage: boolean; onOpen: (id: string) => void; onEdit: (id: string) => void;
}) {
  const t = copy[lang];
  const [filters, setFilters] = useState(emptyFilters);
  const [options, setOptions] = useState<Pick<ExpenseHistoryPage, "paymentMonths" | "recorders">>({ paymentMonths: [], recorders: [] });
  const [page, setPage] = useState<ExpenseHistoryPage | null>(null);
  const [error, setError] = useState<{ code: unknown; after: string | null } | null>(null);
  const [request, setRequest] = useState<HistoryRequest | null>(null);
  const filtered = Object.values(filters).some(value => value.trim());

  function loadPage(after: string | null = null) {
    setError(null);
    setRequest({ after, filters, delay: 0 });
  }

  function changeFilters(next: Filters, delay = 0) {
    setFilters(next);
    setPage(null);
    setError(null);
    setRequest({ after: null, filters: next, delay });
  }

  const clearFilters = () => changeFilters(emptyFilters);

  useEffect(() => loadPage(), [version]);

  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    const { signal } = controller;
    const handle = window.setTimeout(() => {
      api.expenseHistory(request.after, request.filters, signal).then(result => {
        if (signal.aborted) return;
        setOptions({ paymentMonths: result.paymentMonths, recorders: result.recorders });
        setPage(previous => {
          if (!request.after || !previous) return result;
          const loadedIds = new Set(previous.expenses.map(expense => expense.id));
          return { ...result, expenses: [...previous.expenses, ...result.expenses.filter(expense => !loadedIds.has(expense.id))] };
        });
        setRequest(null);
      }, failure => {
        if (signal.aborted) return;
        setError({ code: failureCode(failure), after: request.after });
        setRequest(null);
      });
    }, request.delay);
    return () => {
      window.clearTimeout(handle);
      controller.abort();
    };
  }, [request]);

  return <section aria-labelledby="history-title" className="grid gap-5 sm:gap-6">
    <header>
      <h1 id="history-title" className="text-3xl font-bold tracking-tight sm:text-4xl">{t.expenses}</h1>
      <p className="mt-1 text-muted-foreground">{t.historySubtitle}</p>
    </header>
    <ExpenseHistoryFilters lang={lang} filters={filters} options={options}
      onChange={(field, value) => changeFilters({ ...filters, [field]: value }, field === "note" ? searchDelay : 0)} />
    <div aria-busy={request !== null} className="grid gap-3">
      {page && <HistorySummary summary={page.summary} lang={lang} onClear={filtered && page.summary.matchCount > 0 ? clearFilters : undefined} />}
      {page?.summary.matchCount === 0 && <div className="history-card grid justify-items-center gap-3 px-5 py-12 text-center">
        <span className="history-empty-icon grid size-14 place-items-center rounded-2xl"><Wallet size={25} aria-hidden="true" /></span>
        <p className="font-semibold">{filtered ? t.historyNoMatches : t.historyEmpty}</p>
        {filtered && <Button variant="outline" className="rounded-full" onClick={clearFilters}>{t.historyClearFilters}</Button>}
      </div>}
      {page && page.expenses.length > 0 && <HistoryRows expenses={page.expenses} lang={lang} onOpen={onOpen}
        writeActions={canManage ? { onEdit, refresh: loadPage } : undefined} />}
      {error !== null && <div className="history-error flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
        <p role="alert" className="flex items-center gap-2 text-sm"><AlertCircle size={18} className="shrink-0" aria-hidden="true" />{errorMessage(error.code, lang)}</p>
        <Button variant="outline" className="rounded-full" onClick={() => loadPage(error.after)}>{t.retry}</Button>
      </div>}
      {request && <p role="status" className="text-sm text-muted-foreground">{t.loading}</p>}
      {page?.nextCursor && error === null && <Button variant="outline" className="justify-self-center rounded-full" disabled={request !== null}
        onClick={() => loadPage(page.nextCursor)}>{t.loadMoreExpenses}</Button>}
      {page && page.expenses.length > 0 && !page.nextCursor && <p role="status" className="text-center text-xs text-muted-foreground">{t.endOfHistory}</p>}
    </div>
  </section>;
}
