import { useEffect, useState, type MouseEventHandler, type ReactNode } from "react";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { firstMonth, isMonth, lastMonth, type Expense, type Language, type MonthReview } from "../../../shared/expenses.ts";
import type { TransactionHistoryPage } from "../../../shared/transactions.ts";
import type { MonthlyBudget } from "../../../shared/monthly-budgets.ts";
import { api, failureCode } from "../../lib/api.ts";
import { Amount } from "../../components/Amount.tsx";
import { AnimatedUsdAmount } from "../../components/AnimatedUsdAmount.tsx";
import { Button, Input } from "../../components/ui.tsx";
import { adjacentMonth, copy, displayLocale, errorMessage, parentName, readableDate } from "../../i18n/copy.ts";
import { CategoryIcon, categoryName, useCategoryResolver } from "../categories/CategoryMark.tsx";
import { useWorkspaceCategories } from "../categories/WorkspaceCategories.tsx";
import { HomeWalletBalances } from "./HomeWalletBalances.tsx";
import { BudgetProgress, OverallBudget, useMonthlyBudget } from "../budgets/OverallBudget.tsx";

function ExpenseList({ entries, lang, onOpen }: { entries: Expense[]; lang: Language; onOpen: (id: string) => void }) {
  const resolve = useCategoryResolver();
  return <ul className="page-card divide-y divide-border">
    {entries.map(({ id, category, payment }) => <li key={id}>
      <button onClick={() => onOpen(id)} className="grid min-h-16 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 text-start hover:bg-muted/40">
        <span className="flex min-w-0 items-center gap-3">
          <CategoryIcon category={category} size="md" />
          <span className="grid min-w-0 gap-0.5"><strong dir="auto" className="[overflow-wrap:anywhere]">{categoryName(resolve(category), lang)}</strong>
            <small className="text-muted-foreground">{readableDate(payment.paidOn, lang)} · {parentName(payment.payer, lang)}</small></span>
        </span>
        <Amount value={payment.originalAmount} currency={payment.currency} minimumFractionDigits={payment.currency === "USD" ? 2 : 0} className="money text-end font-semibold" />
      </button>
    </li>)}
  </ul>;
}

function MonthlySection<T>({ lang, month, label, load, children }: {
  lang: Language; month: string; label: string; load: (month: string, signal: AbortSignal) => Promise<T>; children: (data: T) => ReactNode;
}) {
  const t = copy[lang];
  const { refresh } = useWorkspaceCategories();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const request = new AbortController();
    refresh();
    load(month, request.signal).then(
      result => { if (!request.signal.aborted) setData(result); },
      failure => { if (!request.signal.aborted) setError(failureCode(failure)); },
    );
    return () => request.abort();
  }, [month, load, attempt, refresh]);

  return <section aria-label={label}>
    {error != null ? <div className="page-card grid gap-2 p-4">
      <p className="font-semibold">{label}</p>
      <p role="alert" className="text-destructive">{errorMessage(error, lang)}</p>
      <Button variant="outline" className="justify-self-start" onClick={() => {
        setError(null);
        setData(null);
        setAttempt(previous => previous + 1);
      }}>{t.retry}</Button>
    </div> : data === null ? <p role="status" className="text-muted-foreground">{label} · {t.loading}</p> : children(data)}
  </section>;
}

function readCashFlow(month: string, signal: AbortSignal) {
  return api.transactionHistory(null, { month, status: "active" }, signal).then(page => page.summary);
}

function MonthlyCashFlow({ lang, month, isOwner, summary, budgetState }: {
  lang: Language; month: string; isOwner: boolean; summary: TransactionHistoryPage["summary"];
  budgetState: ReturnType<typeof useMonthlyBudget>;
}) {
  const t = copy[lang];
  const state = summary.netCashFlow === "0.00" ? "balanced" : summary.netCashFlow.startsWith("-") ? "deficit" : "surplus";
  const flows = [
    { label: t.monthTotal, originalLabel: t.paidByCurrency, totals: summary.spent, Icon: ArrowUpRight, hero: true },
    { label: t.monthlyIncome, originalLabel: t.receivedByCurrency, totals: summary.received, Icon: ArrowDownLeft, hero: false },
  ];

  return <div className="grid gap-3">
    <dl className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)]">
      {flows.map(({ label, originalLabel, totals, Icon, hero }) => <div key={label} className={`history-card grid min-w-0 content-start gap-2 p-5 sm:p-6 ${hero ? "month-spending-hero" : ""}`}>
        <dt className={`flex items-start gap-2 font-semibold ${hero ? "" : "text-primary"}`}><Icon size={20} strokeWidth={1.8} className="shrink-0" aria-hidden />{label}</dt>
        <dd className={`money min-w-0 font-bold ${totals.convertedTotal.length > 20 ? "text-sm sm:text-base" : totals.convertedTotal.length > 12 ? "text-lg" : hero ? "text-3xl sm:text-4xl" : "text-2xl sm:text-3xl"}`}>
          <AnimatedUsdAmount value={totals.convertedTotal} minimumFractionDigits={2} className="whitespace-normal [overflow-wrap:anywhere]" />
        </dd>
        <dd className={`grid min-w-0 gap-1 border-t pt-3 text-sm ${hero ? "border-primary-foreground/20 text-primary-foreground/90" : "border-border text-muted-foreground"}`}>
          <span>{originalLabel}</span>
          <div className="flex flex-wrap gap-x-4 gap-y-1 font-semibold">
            <Amount value={totals.originalTotals.USD} currency="USD" minimumFractionDigits={2} className="money min-w-0 whitespace-normal [overflow-wrap:anywhere]" />
            <Amount value={totals.originalTotals.LBP} currency="LBP" className="money min-w-0 whitespace-normal [overflow-wrap:anywhere]" />
          </div>
        </dd>
        {hero && <dd className="min-w-0 empty:hidden">
          <OverallBudget lang={lang} month={month} isOwner={isOwner} spent={totals.convertedTotal} state={budgetState} />
        </dd>}
      </div>)}
      <div className="history-card month-net grid min-w-0 content-start gap-2 p-5 sm:p-6" data-state={state}>
        <dt className="flex items-start gap-2 font-semibold"><ArrowLeftRight size={20} strokeWidth={1.8} className="shrink-0" aria-hidden />{t.netCashFlow}</dt>
        <dd className="min-w-0"><AnimatedUsdAmount value={summary.netCashFlow} minimumFractionDigits={2} signDisplay="exceptZero" className={`money whitespace-normal font-bold [overflow-wrap:anywhere] ${summary.netCashFlow.length > 20 ? "text-sm sm:text-base" : summary.netCashFlow.length > 12 ? "text-lg" : "text-2xl sm:text-3xl"}`} /></dd>
        <dd className="text-sm font-semibold">{t[state]}</dd>
      </div>
    </dl>
    {(summary.cashFlowMatchCount ?? summary.matchCount) === 0 && <div className="page-card flex items-center gap-3 p-4 text-muted-foreground"><CalendarDays size={20} className="shrink-0" aria-hidden />
      <p>{summary.matchCount > 0 ? t.noMonthlyCashFlow : t.noActiveMonthlyTransactions}</p>
    </div>}
  </div>;
}

function MonthSpending({ lang, review, budget, onOpen }: {
  lang: Language; review: MonthReview; budget: MonthlyBudget | null; onOpen: (id: string) => void;
}) {
  const t = copy[lang];
  const resolve = useCategoryResolver();
  const byCategory = new Map(review.byCategory.map(row => [row.category, row.convertedTotal]));
  for (const category of Object.keys(budget?.categoryLimits ?? {})) {
    if (!byCategory.has(category)) byCategory.set(category, "0.00");
  }
  return <div className="grid gap-4">
    {byCategory.size > 0 && <section className="page-card px-4 pb-1 pt-3 sm:px-5" aria-labelledby="category-breakdown">
      <h2 id="category-breakdown" className="mb-1 font-semibold">{t.spendingByCategory}</h2>
      <dl className="divide-y divide-border">
        {[...byCategory].map(([category, convertedTotal]) => {
          const current = resolve(category);
          const name = categoryName(current, lang);
          const limit = budget?.categoryLimits[category];
          return <div key={category} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2.5">
            <dt className="flex min-w-0 flex-wrap items-center gap-2 font-semibold">
              <CategoryIcon category={current} /><span dir="auto" className="[overflow-wrap:anywhere]">{name}</span>
              {limit !== undefined && typeof current !== "string" && current.archived &&
                <span className="text-xs font-normal text-muted-foreground">{t.archivedCategories}</span>}
            </dt>
            <dd className={`ms-auto min-w-0 text-end font-semibold ${convertedTotal.length > 20 ? "text-sm sm:text-base" : ""}`}>
              {limit === undefined
                ? <Amount value={convertedTotal} currency="USD" minimumFractionDigits={2} className="money whitespace-normal [overflow-wrap:anywhere]" />
                : <AnimatedUsdAmount value={convertedTotal} minimumFractionDigits={2} localizedCurrency={lang} className="money whitespace-normal [overflow-wrap:anywhere]" />}
            </dd>
            {limit !== undefined && <dd className="min-w-0 basis-full"><BudgetProgress lang={lang} spent={convertedTotal} limit={limit} category={name} /></dd>}
          </div>;
        })}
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

export function MonthlyDashboard({ lang, month, setMonth, onAdd, onOpen, isOwner, onOpenWallets }: {
  lang: Language; month: string; setMonth: (month: string) => void; onAdd?: MouseEventHandler<HTMLButtonElement>; onOpen: (id: string) => void;
  isOwner: boolean; onOpenWallets: () => void;
}) {
  const t = copy[lang];
  const budgetState = useMonthlyBudget(month);
  return <section aria-labelledby="month-title">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 id="month-title" className="text-3xl font-bold">{t.home}</h1>
      {onAdd && <Button aria-haspopup="dialog" onClick={onAdd}><Plus size={18} aria-hidden />{t.addExpense}</Button>}
    </div>
    <div className="page-card mt-4 flex items-center gap-2 px-2 py-1.5 sm:px-4">
      <Button variant="ghost" className="min-w-11 px-2" aria-label={t.previousMonth} disabled={month === firstMonth} onClick={() => setMonth(adjacentMonth(month, -1))}><ChevronLeft className="rtl:rotate-180" size={20} aria-hidden /></Button>
      <Input aria-label={t.transactionMonth} type="month" dir="ltr" lang={displayLocale(lang)} className="date-control money w-auto flex-1" value={month} min={firstMonth} max={lastMonth} onChange={e => { if (isMonth(e.target.value)) setMonth(e.target.value); }} />
      <Button variant="ghost" className="min-w-11 px-2" aria-label={t.nextMonth} disabled={month === lastMonth} onClick={() => setMonth(adjacentMonth(month, 1))}><ChevronRight className="rtl:rotate-180" size={20} aria-hidden /></Button>
    </div>
    <div className="mt-4 grid gap-4">
      <MonthlySection key={`cash-flow-${month}`} lang={lang} month={month} label={t.monthlyCashFlow} load={readCashFlow}>
        {summary => <MonthlyCashFlow lang={lang} month={month} isOwner={isOwner} summary={summary} budgetState={budgetState} />}
      </MonthlySection>
      <HomeWalletBalances lang={lang} isOwner={isOwner} onOpenWallets={onOpenWallets} />
      <MonthlySection key={`spending-${month}`} lang={lang} month={month} label={t.monthlyExpenseDetails} load={api.reviewMonth}>
        {review => <MonthSpending lang={lang} review={review} budget={budgetState.budget} onOpen={onOpen} />}
      </MonthlySection>
    </div>
  </section>;
}
