import { Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import { categories, type Expense, type ExpenseHistoryPage, type Language } from "../shared/expenses.ts";
import { api, failureCode } from "./api.ts";
import { Amount, PaymentRate } from "./components/Amount.tsx";
import { CategoryChip, CategoryIcon } from "./components/CategoryMark.tsx";
import { Button } from "./components/ui.tsx";
import { copy, errorMessage, parentName, readableDate } from "./copy.ts";

function HistoryAmounts({ payment, lang }: { payment: Expense["payment"]; lang: Language }) {
  const t = copy[lang];
  return <span className="grid justify-items-start gap-0.5">
    <Amount value={payment.originalAmount} currency={payment.currency} lang={lang}
      minimumFractionDigits={payment.currency === "USD" ? 2 : 0} className="font-semibold" />
    {payment.currency === "LBP" && <span className="text-xs text-muted-foreground">
      <span className="sr-only">{t.usdEquivalent} </span>
      <Amount value={payment.usdEquivalent} currency="USD" lang={lang} minimumFractionDigits={2} />
    </span>}
  </span>;
}

function StatusBadge({ voided, lang }: { voided: boolean; lang: Language }) {
  return <span className="history-status inline-flex w-fit rounded-full px-2.5 py-1 text-xs font-medium" data-voided={voided}>
    {voided ? copy[lang].voidedStatus : copy[lang].paidStatus}
  </span>;
}

function HistoryRows({ expenses, lang, onOpen }: {
  expenses: Expense[];
  lang: Language;
  onOpen: (id: string) => void;
}) {
  const t = copy[lang];
  const columns = [t.date, t.note, t.category, t.amount, t.historyRate, t.recorder, t.expenseStatus];
  return <div className="history-card">
    <div className="hidden overflow-x-auto md:block">
      <table aria-label={t.expenses} className="w-full text-sm">
        <thead className="bg-muted text-xs text-muted-foreground">
          <tr>{columns.map(column => <th key={column} scope="col" className="px-3 py-3.5 text-start font-medium">{column}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-border">
          {expenses.map(({ id, payment, note, category, recorder, voided }) => <tr key={id}
            className="history-entry cursor-pointer hover:bg-muted/55" data-voided={Boolean(voided)} onClick={() => onOpen(id)}>
            <td className="whitespace-nowrap px-3 py-4"><time dateTime={payment.paidOn}>{readableDate(payment.paidOn, lang)}</time></td>
            <td className="max-w-56 px-3 py-4">
              <button type="button" dir="auto" className="history-label block max-w-full truncate rounded-sm text-start font-semibold"
                aria-label={note ? undefined : `${t.details} · ${categories[category][lang]}`}
                onClick={event => { event.stopPropagation(); onOpen(id); }}>
                {note || "—"}
              </button>
            </td>
            <td className="px-3 py-4"><CategoryChip category={category} lang={lang} /></td>
            <td className="history-amount px-3 py-4"><HistoryAmounts payment={payment} lang={lang} /></td>
            <td className="whitespace-nowrap px-3 py-4">{payment.rate ? <PaymentRate value={payment.rate} lang={lang} /> : "—"}</td>
            <td className="whitespace-nowrap px-3 py-4">{parentName(recorder, lang)}</td>
            <td className="px-3 py-4"><StatusBadge voided={Boolean(voided)} lang={lang} /></td>
          </tr>)}
        </tbody>
      </table>
    </div>
    <ul aria-label={t.expenses} className="divide-y divide-border md:hidden">
      {expenses.map(({ id, payment, note, category, recorder, voided }) => <li key={id} className="history-entry" data-voided={Boolean(voided)}>
        <button type="button" className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2.5 px-3 py-4 text-start hover:bg-muted/55"
          onClick={() => onOpen(id)}>
          <CategoryIcon category={category} className="size-9 rounded-xl" />
          <span className="grid min-w-0 gap-0.5">
            <span dir="auto" className="history-label truncate font-semibold">{note || categories[category][lang]}</span>
            {note && <span className="text-xs text-muted-foreground">{categories[category][lang]}</span>}
            <span className="text-xs text-muted-foreground">
              <time dateTime={payment.paidOn}>{readableDate(payment.paidOn, lang)}</time> · {parentName(recorder, lang)}
            </span>
          </span>
          <span className="grid justify-items-end gap-1 text-sm">
            <span className="history-amount text-end"><HistoryAmounts payment={payment} lang={lang} /></span>
            <StatusBadge voided={Boolean(voided)} lang={lang} />
          </span>
        </button>
      </li>)}
    </ul>
  </div>;
}

export function ExpensesHistory({ lang, onOpen }: { lang: Language; onOpen: (id: string) => void }) {
  const t = copy[lang];
  const [page, setPage] = useState<ExpenseHistoryPage | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [request, setRequest] = useState<{ after: string | null } | null>({ after: null });

  useEffect(() => {
    if (!request) return;
    let active = true;
    api.expenseHistory(request.after).then(result => {
      if (!active) return;
      setPage(previous => {
        if (!request.after || !previous) return result;
        const loadedIds = new Set(previous.expenses.map(expense => expense.id));
        return { expenses: [...previous.expenses, ...result.expenses.filter(expense => !loadedIds.has(expense.id))], nextCursor: result.nextCursor };
      });
      setRequest(null);
    }, failure => {
      if (!active) return;
      setError(failureCode(failure));
      setRequest(null);
    });
    return () => { active = false; };
  }, [request]);

  function loadNextPage() {
    setError(null);
    setRequest({ after: page?.nextCursor ?? null });
  }

  return <section aria-labelledby="history-title" aria-busy={request !== null} className="grid gap-5 sm:gap-6">
    <h1 id="history-title" className="text-3xl font-bold tracking-tight sm:text-4xl">{t.expenses}</h1>
    {page?.expenses.length === 0 && <div className="history-card flex items-center gap-3 p-5 text-muted-foreground">
      <Wallet size={20} aria-hidden="true" /><p>{t.historyEmpty}</p>
    </div>}
    {page && page.expenses.length > 0 && <HistoryRows expenses={page.expenses} lang={lang} onOpen={onOpen} />}
    {error !== null && <div className="history-card flex flex-wrap items-center justify-between gap-3 p-4">
      <p role="alert" className="text-sm text-destructive">{errorMessage(error, lang)}</p>
      <Button variant="outline" className="rounded-full" onClick={loadNextPage}>{t.retry}</Button>
    </div>}
    {request && <p role="status" className="text-sm text-muted-foreground">{t.loading}</p>}
    {page?.nextCursor && error === null && <Button variant="outline" className="justify-self-center rounded-full" disabled={request !== null}
      onClick={loadNextPage}>{t.loadMoreExpenses}</Button>}
    {page && page.expenses.length > 0 && !page.nextCursor && <p role="status" className="text-center text-xs text-muted-foreground">{t.endOfHistory}</p>}
  </section>;
}
