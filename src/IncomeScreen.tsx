import { useEffect, useState } from "react";
import { ArrowLeft, Pencil } from "lucide-react";
import type { Language } from "../shared/expenses.ts";
import type { Income, IncomeDetails } from "../shared/income.ts";
import { api, failureCode } from "./api.ts";
import { Amount, ExchangeRate } from "./components/Amount.tsx";
import { CategoryChip } from "./components/CategoryMark.tsx";
import { Button } from "./components/ui.tsx";
import { copy, errorMessage, parentName } from "./copy.ts";
import { IncomeCorrectionHistory } from "./CorrectionHistory.tsx";
import { DeleteIncomeAction } from "./DeleteIncomeAction.tsx";
import { HistoryDate } from "./HistoryLedger.tsx";
import { IncomeForm } from "./IncomeForm.tsx";
import { IncomeHistory } from "./IncomeHistory.tsx";
import { cn } from "./lib/utils.ts";

function useIncomeDetails(id: string) {
  const [data, setData] = useState<IncomeDetails>();
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const request = new AbortController();
    api.incomeDetails(id, request.signal).then(
      next => { if (!request.signal.aborted) setData(next); },
      failure => { if (!request.signal.aborted) setError(failureCode(failure)); },
    );
    return () => request.abort();
  }, [id, attempt]);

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

function IncomeAmount({ entry, className }: { entry: Income; className?: string }) {
  return <Amount value={entry.originalAmount} currency={entry.currency} minimumFractionDigits={entry.currency === "USD" ? 2 : 0} className={cn("money whitespace-normal [overflow-wrap:anywhere]", className)} />;
}

function IncomeDetailScreen({ id, lang, canManage, startEditing, onBack, onSaved, onDeleted, onRefreshHistory }: {
  id: string; lang: Language; canManage: boolean; startEditing: boolean;
  onBack: () => void; onSaved: (entry: Income) => void; onDeleted: () => void; onRefreshHistory: () => void;
}) {
  const t = copy[lang];
  const { data: entry, error, retry } = useIncomeDetails(id);
  const [mode, setMode] = useState<"view" | "row-edit" | "detail-edit">(startEditing ? "row-edit" : "view");
  useEffect(() => {
    if (!canManage) setMode("view");
  }, [canManage]);

  function refresh() {
    setMode("view");
    onRefreshHistory();
    retry();
  }

  function cancelEdit() {
    if (mode === "row-edit") onBack();
    else setMode("view");
  }

  return <div className="mx-auto max-w-2xl">
    <Button variant="ghost" className="mb-3 rounded-full" onClick={() => {
      if (error === "not-found") onRefreshHistory();
      onBack();
    }}>
      <ArrowLeft size={17} className="rtl:rotate-180" aria-hidden />{t.back}
    </Button>
    {error != null ? <ReadError error={error} retry={() => { onRefreshHistory(); retry(); }} lang={lang} /> : entry ? (
      <section className="history-card p-5 sm:p-7" aria-labelledby="income-details-title">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h1 id="income-details-title" className="text-3xl font-bold">{t.incomeDetails}</h1>
          {canManage && <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="rounded-full motion-safe:transition-transform motion-safe:active:scale-95" aria-haspopup="dialog" onClick={() => setMode("detail-edit")}>
              <Pencil size={17} strokeWidth={1.8} aria-hidden />{t.correctIncome}
            </Button>
            <DeleteIncomeAction income={entry} revision={entry.revision} lang={lang} onDeleted={onDeleted} onRefresh={refresh} />
          </div>}
        </div>
        <dl>
          <div className="money-entry mb-4">
            <dt className="text-sm font-semibold">{t.original}</dt>
            <dd className="mt-1"><IncomeAmount entry={entry} className="text-xl font-bold sm:text-3xl" /></dd>
            {entry.currency === "LBP" && <>
              <dt className="mt-3 text-sm text-muted-foreground">{t.usdEquivalent}</dt>
              <dd className="mt-1"><Amount value={entry.usdEquivalent} currency="USD" minimumFractionDigits={2} className="money whitespace-normal text-lg font-bold [overflow-wrap:anywhere]" /></dd>
            </>}
          </div>
          <div className="flex justify-between gap-3 border-b border-border py-3">
            <dt className="text-sm text-muted-foreground">{t.category}</dt>
            <dd className="text-end"><CategoryChip category={entry.category} lang={lang} /></dd>
          </div>
          <div className="flex justify-between gap-3 border-b border-border py-3">
            <dt className="text-sm text-muted-foreground">{t.incomeDate}</dt>
            <dd className="text-end font-semibold"><HistoryDate value={entry.receivedOn} lang={lang} /></dd>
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
        {canManage && mode !== "view" && <IncomeForm lang={lang} correction={{ entry, onRefresh: refresh }} onClose={cancelEdit} onSaved={onSaved} />}
      </section>
    ) : <p role="status" className="text-sm text-muted-foreground">{t.loading}</p>}
  </div>;
}

export function IncomeScreen({ lang, canManage }: { lang: Language; canManage: boolean }) {
  const [detail, setDetail] = useState<{ id: string; edit: boolean; version: number } | null>(null);
  const [adding, setAdding] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!canManage) setAdding(false);
  }, [canManage]);

  function refreshHistory() {
    setVersion(previous => previous + 1);
  }

  function showSavedIncome(entry: Income) {
    refreshHistory();
    setAdding(false);
    setDetail(previous => ({ id: entry.id, edit: false, version: (previous?.version ?? 0) + 1 }));
  }

  return <>
    <div hidden={detail !== null}>
      <IncomeHistory lang={lang} version={version} canManage={canManage}
        onOpen={id => setDetail({ id, edit: false, version: 0 })}
        onEdit={id => setDetail({ id, edit: true, version: 0 })} onAdd={() => setAdding(true)} />
    </div>
    {detail && <IncomeDetailScreen key={`${detail.id}:${detail.version}`} id={detail.id} lang={lang} canManage={canManage}
      startEditing={detail.edit} onBack={() => setDetail(null)} onSaved={showSavedIncome}
      onRefreshHistory={refreshHistory} onDeleted={() => { refreshHistory(); setDetail(null); }} />}
    {canManage && adding && <IncomeForm lang={lang} onClose={() => setAdding(false)} onSaved={showSavedIncome} />}
  </>;
}
