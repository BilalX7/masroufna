import { useEffect, useState, type MouseEventHandler } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { categories, firstMonth, isMonth, lastMonth, type Expense, type Language, type MonthReview } from "../shared/expenses.ts";
import { api, failureCode } from "./api.ts";
import { Amount } from "./components/Amount.tsx";
import { Button, Input } from "./components/ui.tsx";
import { adjacentMonth, copy, displayLocale, errorMessage, parentName, readableDate } from "./copy.ts";

function ExpenseList({ entries, lang, onOpen }: { entries: Expense[]; lang: Language; onOpen: (id: string) => void }) {
  return <ul className="page-card divide-y divide-border">
    {entries.map(({ id, category, payment }) => <li key={id}>
      <button onClick={() => onOpen(id)} className="grid min-h-16 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 text-start hover:bg-muted/40">
        <span className="grid min-w-0 gap-0.5">
          <strong>{categories[category][lang]}</strong>
          <small className="text-muted-foreground">{readableDate(payment.paidOn, lang)} · {parentName(payment.payer, lang)}</small>
        </span>
        <Amount value={payment.originalAmount} currency={payment.currency} minimumFractionDigits={payment.currency === "USD" ? 2 : 0} className="text-end font-semibold" />
      </button>
    </li>)}
  </ul>;
}

function MonthSpending({ lang, month, onOpen }: { lang: Language; month: string; onOpen: (id: string) => void }) {
  const t = copy[lang];
  const [review, setReview] = useState<MonthReview | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    api.reviewMonth(month).then(
      result => { if (active) setReview(result); },
      failure => { if (active) setError(failureCode(failure)); },
    );
    return () => { active = false; };
  }, [month, attempt]);

  if (error != null) return <div className="mt-4 grid gap-2">
    <p role="alert">{errorMessage(error, lang)}</p>
    <Button variant="outline" className="justify-self-start" onClick={() => {
      setError(null);
      setAttempt(attempt + 1);
    }}>{t.retry}</Button>
  </div>;
  if (!review) return <p role="status" className="mt-4 text-muted-foreground">{t.loading}</p>;

  return <div className="mt-4 grid gap-4">
    <dl className="rounded-[1.25rem] bg-primary px-5 py-4 text-primary-foreground sm:p-6">
      <dt className="font-semibold">{t.monthTotal}</dt>
      <dd className="mt-1 text-start font-bold"><Amount value={review.convertedTotal} currency="USD" minimumFractionDigits={2} className={review.convertedTotal.length > 11 ? "text-base" : "text-3xl sm:text-4xl"} /></dd>
    </dl>
    <section className="page-card p-4 sm:px-5" aria-labelledby="currency-breakdown">
      <h2 id="currency-breakdown" className="mb-3 font-semibold">{t.paidByCurrency}</h2>
      <dl className="flex flex-wrap gap-3">
        {(["USD", "LBP"] as const).map(currency => <div key={currency} className="min-w-min flex-[1_1_7.5rem]">
          <dt className="text-sm font-semibold text-muted-foreground">{t.currencyName[currency]}</dt>
          <dd className="mt-1 font-semibold"><Amount value={review.originalTotals[currency]} currency={currency} minimumFractionDigits={currency === "USD" ? 2 : 0} /></dd>
        </div>)}
      </dl>
    </section>
    {review.byCategory.length > 0 && <section className="page-card px-4 pb-1 pt-3 sm:px-5" aria-labelledby="category-breakdown">
      <h2 id="category-breakdown" className="mb-1 font-semibold">{t.spendingByCategory}</h2>
      <dl className="divide-y divide-border">
        {review.byCategory.map(({ category, convertedTotal }) => <div key={category} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2.5">
          <dt className="font-semibold">{categories[category][lang]}</dt>
          <dd className="ms-auto text-end font-semibold"><Amount value={convertedTotal} currency="USD" minimumFractionDigits={2} /></dd>
        </div>)}
      </dl>
    </section>}
    <section aria-labelledby="recent-expenses">
      <h2 id="recent-expenses" className="mb-2 font-semibold">{t.recentExpenses}</h2>
      {review.expenses.length === 0
        ? <div className="page-card flex items-center gap-3 p-5 text-muted-foreground"><CalendarDays className="shrink-0" size={20} aria-hidden /><p>{review.voidedExpenses.length ? t.noActiveExpenses : t.empty}</p></div>
        : <ExpenseList entries={review.expenses} lang={lang} onOpen={onOpen} />}
    </section>
    {review.voidedExpenses.length > 0 && <details>
      <summary className="mb-2 cursor-pointer py-2 font-semibold text-muted-foreground">{t.voidedExpenses}</summary>
      <ExpenseList entries={review.voidedExpenses} lang={lang} onOpen={onOpen} />
    </details>}
  </div>;
}

export function MonthlyDashboard({ lang, month, setMonth, onAdd, onOpen }: {
  lang: Language; month: string; setMonth: (month: string) => void; onAdd?: MouseEventHandler<HTMLButtonElement>; onOpen: (id: string) => void;
}) {
  const t = copy[lang];
  return <section aria-labelledby="month-title">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 id="month-title" className="text-3xl font-bold">{t.monthView}</h1>
      {onAdd && <Button aria-haspopup="dialog" onClick={onAdd}><Plus size={18} aria-hidden />{t.addExpense}</Button>}
    </div>
    <div className="page-card mt-4 flex items-center gap-2 px-2 py-1.5 sm:px-4">
      <Button variant="ghost" className="min-w-11 px-2" aria-label={t.previousMonth} disabled={month === firstMonth} onClick={() => setMonth(adjacentMonth(month, -1))}><ChevronLeft className="rtl:rotate-180" size={20} aria-hidden /></Button>
      <Input aria-label={t.month} type="month" dir="ltr" lang={displayLocale(lang)} className="date-control w-auto flex-1" value={month} min={firstMonth} max={lastMonth} onChange={e => { if (isMonth(e.target.value)) setMonth(e.target.value); }} />
      <Button variant="ghost" className="min-w-11 px-2" aria-label={t.nextMonth} disabled={month === lastMonth} onClick={() => setMonth(adjacentMonth(month, 1))}><ChevronRight className="rtl:rotate-180" size={20} aria-hidden /></Button>
    </div>
    <MonthSpending key={month} lang={lang} month={month} onOpen={onOpen} />
  </section>;
}
