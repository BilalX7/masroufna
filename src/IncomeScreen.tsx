import { useEffect, useState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, HandCoins, Pencil, Plus } from "lucide-react";
import { dateToday } from "../shared/calendar.ts";
import { firstMonth, type Language } from "../shared/expenses.ts";
import { incomeCategoryLabels, type Income, type IncomeDetails } from "../shared/income.ts";
import { api, failureCode } from "./api.ts";
import { Amount, ExchangeRate } from "./components/Amount.tsx";
import { CategoryChip, CategoryIcon } from "./components/CategoryMark.tsx";
import { Button } from "./components/ui.tsx";
import { adjacentMonth, copy, errorMessage, parentName, readableDate } from "./copy.ts";
import { IncomeCorrectionHistory } from "./CorrectionHistory.tsx";
import { DeleteRecordAction } from "./DeleteRecordAction.tsx";
import { IncomeForm } from "./IncomeForm.tsx";
import { cn } from "./lib/utils.ts";

function useIncomeRead<T>(load: (value: string, signal: AbortSignal) => Promise<T>, value: string) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const request = new AbortController();
    load(value, request.signal).then(
      next => { if (!request.signal.aborted) setData(next); },
      failure => { if (!request.signal.aborted) setError(failureCode(failure)); },
    );
    return () => request.abort();
  }, [load, value, attempt]);

  return {
    data, error,
    retry() {
      setData(undefined);
      setError(null);
      setAttempt(previous => previous + 1);
    },
  };
}

function ReadError({ error, retry, lang }: { error: unknown; retry: () => void; lang: Language }) {
  const t = copy[lang];
  return <div className="history-card grid justify-items-center gap-3 px-6 py-12 text-center">
    <p role="alert">{error === "not-found" ? t.incomeNotFound : errorMessage(error, lang)}</p>
    <Button variant="outline" className="rounded-full" onClick={retry}>{t.retry}</Button>
  </div>;
}

function IncomeDate({ entry, lang }: { entry: Income; lang: Language }) {
  return <time dateTime={entry.receivedOn} dir="ltr" className="money"><bdi>{readableDate(entry.receivedOn, lang)}</bdi></time>;
}

function IncomeAmount({ entry, className }: { entry: Income; className?: string }) {
  return <Amount value={entry.originalAmount} currency={entry.currency} minimumFractionDigits={entry.currency === "USD" ? 2 : 0} className={cn("money", className)} />;
}

function IncomeLedgerAmount({ entry, lang }: { entry: Income; lang: Language }) {
  const t = copy[lang];
  if (entry.currency === "USD") return <IncomeAmount entry={entry} className="font-semibold" />;
  return <span className="grid gap-0.5">
    <span><span className="sr-only">{t.usdEquivalent} </span><Amount value={entry.usdEquivalent} currency="USD" minimumFractionDigits={2} className="money font-semibold" /></span>
    <span className="text-xs text-muted-foreground"><span className="sr-only">{t.original} </span><IncomeAmount entry={entry} /></span>
  </span>;
}

function MonthlyIncome({ lang, month, onOpen }: { lang: Language; month: string; onOpen: (id: string) => void }) {
  const t = copy[lang];
  const { data, error, retry } = useIncomeRead(api.incomeMonth, month);
  if (error != null) return <ReadError error={error} retry={retry} lang={lang} />;
  if (!data) return <p role="status" className="text-sm text-muted-foreground">{t.loading}</p>;
  if (!data.length) return <div className="history-card grid justify-items-center gap-5 px-6 py-14 text-center">
    <div className="history-empty-icon grid size-20 place-items-center rounded-[1.75rem]"><HandCoins size={34} strokeWidth={1.8} aria-hidden /></div>
    <h2 className="text-lg font-semibold">{t.incomeEmpty}</h2>
  </div>;

  return <div className="history-card">
    <div className="hidden overflow-x-auto md:block">
      <table className="w-full text-sm" aria-label={t.income}>
        <thead className="bg-muted/60 text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="px-4 py-3 text-start font-medium">{t.incomeDate}</th>
            <th scope="col" className="px-4 py-3 text-start font-medium">{t.note}</th>
            <th scope="col" className="px-4 py-3 text-start font-medium">{t.category}</th>
            <th scope="col" className="px-4 py-3 text-start font-medium">{t.incomeAmount}</th>
            <th scope="col" className="px-4 py-3 text-start font-medium"><span className="sr-only">{t.expenseActions}</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {data.map(entry => <tr key={entry.id} className="transition-colors hover:bg-muted/40">
            <td className="whitespace-nowrap px-4 py-3"><IncomeDate entry={entry} lang={lang} /></td>
            <td className="w-1/3 px-4 py-3 font-medium"><span dir="auto" className="whitespace-pre-wrap [overflow-wrap:anywhere]">{entry.note ?? "—"}</span></td>
            <td className="px-4 py-3"><CategoryChip category={entry.category} lang={lang} /></td>
            <td className="px-4 py-3"><IncomeLedgerAmount entry={entry} lang={lang} /></td>
            <td className="px-4 py-2 text-end">
              <Button variant="ghost" className="whitespace-nowrap rounded-full text-primary" onClick={() => onOpen(entry.id)}>{t.viewDetails}</Button>
            </td>
          </tr>)}
        </tbody>
      </table>
    </div>
    <ul className="divide-y divide-border md:hidden" aria-label={t.income}>
      {data.map(entry => <li key={entry.id}>
        <button type="button" className="flex min-h-18 w-full flex-wrap items-center gap-x-3 gap-y-1 p-4 text-start hover:bg-muted/40" onClick={() => onOpen(entry.id)}>
          <span className="flex min-w-0 flex-[1_1_8.25rem] items-center gap-3">
            <CategoryIcon category={entry.category} className="size-9 rounded-xl" />
            <span className="min-w-0 text-sm">
              <span dir="auto" className="block whitespace-pre-wrap font-medium [overflow-wrap:anywhere]">{entry.note || incomeCategoryLabels[entry.category][lang]}</span>
              {entry.note && <span className="block text-xs text-muted-foreground">{incomeCategoryLabels[entry.category][lang]}</span>}
              <span className="text-xs text-muted-foreground"><IncomeDate entry={entry} lang={lang} /></span>
            </span>
          </span>
          <span className="ms-auto text-end text-sm"><IncomeLedgerAmount entry={entry} lang={lang} /></span>
        </button>
      </li>)}
    </ul>
  </div>;
}

function IncomeDetailScreen({ id, lang, canManage, onBack, onSaved, onDeleted }: {
  id: string; lang: Language; canManage: boolean; onBack: () => void; onSaved: (entry: Income) => void; onDeleted: () => void;
}) {
  const t = copy[lang];
  const { data: entry, error, retry } = useIncomeRead(api.incomeDetails, id);
  const [editing, setEditing] = useState<IncomeDetails | null>(null);
  useEffect(() => {
    if (!canManage) setEditing(null);
  }, [canManage]);

  return <div className="mx-auto max-w-2xl">
    <Button variant="ghost" className="mb-3 rounded-full" onClick={onBack}>
      <ArrowLeft size={17} className="rtl:rotate-180" aria-hidden />{t.back}
    </Button>
    {error != null ? <ReadError error={error} retry={retry} lang={lang} /> : entry ? (
      <section className="history-card p-5 sm:p-7" aria-labelledby="income-details-title">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h1 id="income-details-title" className="text-3xl font-bold">{t.incomeDetails}</h1>
          {canManage && <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="rounded-full motion-safe:transition-transform motion-safe:active:scale-95" aria-haspopup="dialog" onClick={() => setEditing(entry)}>
              <Pencil size={17} aria-hidden />{t.correctIncome}
            </Button>
            <DeleteRecordAction lang={lang}
              labels={{ action: t.deleteIncome, title: t.deleteIncomeConfirm, effect: t.deleteIncomeEffect,
                conflict: t.deleteIncomeConflict, notFound: t.incomeNotFound, refresh: t.refreshIncome }}
              summary={<>
                <div>
                  <p className="text-sm text-muted-foreground">{t.incomeDate}</p>
                  <IncomeDate entry={entry} lang={lang} />
                </div>
                <IncomeAmount entry={entry} className="font-semibold" />
              </>}
              note={entry.note} onConfirm={() => api.deleteIncome(entry.id, entry.revision)}
              onDeleted={onDeleted} onRefresh={retry} />
          </div>}
        </div>
        <dl>
          <div className="money-entry mb-4">
            <dt className="text-sm font-semibold">{t.original}</dt>
            <dd className="mt-1"><IncomeAmount entry={entry} className="text-xl font-bold sm:text-3xl" /></dd>
            {entry.currency === "LBP" && <>
              <dt className="mt-3 text-sm text-muted-foreground">{t.usdEquivalent}</dt>
              <dd className="mt-1"><Amount value={entry.usdEquivalent} currency="USD" minimumFractionDigits={2} className="money text-lg font-bold" /></dd>
            </>}
          </div>
          <div className="flex justify-between gap-3 border-b border-border py-3">
            <dt className="text-sm text-muted-foreground">{t.category}</dt>
            <dd className="text-end"><CategoryChip category={entry.category} lang={lang} /></dd>
          </div>
          <div className="flex justify-between gap-3 border-b border-border py-3">
            <dt className="text-sm text-muted-foreground">{t.incomeDate}</dt>
            <dd className="text-end font-semibold"><IncomeDate entry={entry} lang={lang} /></dd>
          </div>
          {entry.rate !== null && <div className="flex justify-between gap-3 border-b border-border py-3">
            <dt className="text-sm text-muted-foreground">{t.incomeRate}</dt>
            <dd className="text-end font-semibold">
              <ExchangeRate value={entry.rate} />
            </dd>
          </div>}
          <div className="flex justify-between gap-3 py-3">
            <dt className="text-sm text-muted-foreground">{t.recorder}</dt>
            <dd dir="auto" className="text-end font-semibold">{parentName(entry.recorder, lang)}</dd>
          </div>
          {entry.note && <div className="grid gap-1 border-t border-border py-3">
            <dt className="text-sm text-muted-foreground">{t.note}</dt>
            <dd dir="auto" className="whitespace-pre-wrap [overflow-wrap:anywhere]">{entry.note}</dd>
          </div>}
        </dl>
        <IncomeCorrectionHistory corrections={entry.corrections} lang={lang} />
        {canManage && editing && <IncomeForm lang={lang} correction={{ entry: editing, onRefresh: () => {
          setEditing(null);
          retry();
        } }} onClose={() => setEditing(null)} onSaved={onSaved} />}
      </section>
    ) : <p role="status" className="text-sm text-muted-foreground">{t.loading}</p>}
  </div>;
}

export function IncomeScreen({ lang, canManage }: { lang: Language; canManage: boolean }) {
  const t = copy[lang];
  const currentMonth = dateToday().slice(0, 7);
  const [month, setMonth] = useState(currentMonth);
  const [entryId, setEntryId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!canManage) setAdding(false);
  }, [canManage]);

  function showSavedIncome(entry: Income) {
    setMonth(entry.receivedOn.slice(0, 7));
    setVersion(previous => previous + 1);
    setAdding(false);
    setEntryId(null);
  }

  if (entryId) return <IncomeDetailScreen key={entryId} id={entryId} lang={lang} canManage={canManage}
    onBack={() => setEntryId(null)} onSaved={showSavedIncome} onDeleted={() => setEntryId(null)} />;
  return <section aria-labelledby="income-title">
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 sm:mb-7">
      <h1 id="income-title" className="text-3xl font-bold sm:text-4xl">{t.income}</h1>
      {canManage && <Button className="rounded-full" aria-haspopup="dialog" onClick={() => setAdding(true)}>
        <Plus size={18} aria-hidden />{t.addIncome}
      </Button>}
    </div>
    <div className="history-filter-control mb-5 inline-flex items-center gap-1 border bg-card p-1">
      <Button variant="ghost" className="min-w-11 rounded-full px-2" aria-label={t.previousMonth}
        disabled={month === firstMonth} onClick={() => setMonth(adjacentMonth(month, -1))}>
        <ChevronLeft className="rtl:rotate-180" size={17} aria-hidden />
      </Button>
      <span aria-live="polite" dir="ltr" className="money min-w-36 text-center text-sm font-semibold">
        <bdi>{readableDate(month, lang, true)}</bdi>
      </span>
      <Button variant="ghost" className="min-w-11 rounded-full px-2" aria-label={t.nextMonth}
        disabled={month >= currentMonth} onClick={() => setMonth(adjacentMonth(month, 1))}>
        <ChevronRight className="rtl:rotate-180" size={17} aria-hidden />
      </Button>
    </div>
    <MonthlyIncome key={`${month}:${version}`} lang={lang} month={month} onOpen={setEntryId} />
    {canManage && adding && <IncomeForm lang={lang} onClose={() => setAdding(false)} onSaved={showSavedIncome} />}
  </section>;
}
