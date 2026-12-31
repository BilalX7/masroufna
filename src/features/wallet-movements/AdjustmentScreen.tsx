import { useEffect, useState } from "react";
import { ArrowLeft, Pencil } from "lucide-react";
import type { Adjustment, AdjustmentDetails, AdjustmentValues } from "../../../shared/adjustments.ts";
import type { Language } from "../../../shared/expenses.ts";
import { api, failureCode } from "../../lib/api.ts";
import { AdjustmentForm } from "./AdjustmentForm.tsx";
import { Amount } from "../../components/Amount.tsx";
import { Button } from "../../components/ui.tsx";
import { copy, errorMessage, parentName } from "../../i18n/copy.ts";
import { HistoryPanel } from "../transactions/CorrectionHistory.tsx";
import { DeleteRecordAction } from "../../components/DeleteRecordAction.tsx";
import { HistoryDate } from "../transactions/HistoryLedger.tsx";

const moneyClass = "money font-semibold whitespace-normal [overflow-wrap:anywhere]";

export function DeleteAdjustmentAction({ entry, lang, iconOnly, onDeleted, onRefresh }: {
  entry: Adjustment; lang: Language; iconOnly?: boolean; onDeleted: () => void; onRefresh: () => void;
}) {
  const t = copy[lang];
  return <DeleteRecordAction lang={lang} iconOnly={iconOnly}
    labels={{ action: t.deleteAdjustment, title: t.deleteAdjustmentConfirm, effect: t.deleteAdjustmentEffect,
      conflict: t.deleteAdjustmentConflict, notFound: t.adjustmentNotFound, refresh: t.adjustmentReview }}
    summary={<>
      <div><bdi className="block font-semibold [overflow-wrap:anywhere]">{entry.wallet.name}</bdi><HistoryDate value={entry.effectiveDate} lang={lang} /></div>
      <Amount value={entry.originalAmount} currency={entry.currency} signDisplay="always" className={moneyClass} />
    </>}
    note={entry.reason} onConfirm={balances => api.deleteAdjustment(entry.id, entry.revision, balances)}
    feedback={{ successTitle: t.adjustmentDeleted, reviewKey: entry.revision, lookup: async () => (await api.adjustment(entry.id)).revision }}
    onDeleted={onDeleted} onRefresh={onRefresh} />;
}

function adjustmentFields(entry: AdjustmentValues, lang: Language) {
  const t = copy[lang];
  return [
    { label: t.adjustmentPrior, value: <Amount value={entry.priorBalance} currency={entry.currency} className={moneyClass} /> },
    { label: t.adjustmentCount, value: <Amount value={entry.countedAmount} currency={entry.currency} className={moneyClass} /> },
    { label: t.adjustmentDate, value: <HistoryDate value={entry.effectiveDate} lang={lang} /> },
    { label: t.adjustmentReason, value: <span dir="auto" className="whitespace-pre-wrap [overflow-wrap:anywhere]">{entry.reason}</span> },
  ];
}

export function AdjustmentScreen({ id, lang, canManage, editing, onBack, onEdit, onCloseEdit, onSaved, onDeleted }: {
  id: string; lang: Language; canManage: boolean; editing: boolean; onBack: () => void; onEdit: () => void;
  onCloseEdit: () => void; onSaved: (entry: Adjustment) => void; onDeleted: () => void;
}) {
  const t = copy[lang];
  const [entry, setEntry] = useState<AdjustmentDetails | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void api.adjustment(id, controller.signal).then(result => {
      if (!controller.signal.aborted) { setEntry(result); setError(null); }
    }, cause => { if (!controller.signal.aborted) setError(failureCode(cause)); });
    return () => controller.abort();
  }, [id, attempt]);

  function refresh() {
    setEntry(null);
    setError(null);
    setAttempt(previous => previous + 1);
  }

  return <section className="mx-auto grid max-w-3xl gap-4" aria-labelledby="adjustment-title">
    <Button variant="ghost" className="justify-self-start" onClick={onBack}><ArrowLeft size={17} className="rtl:rotate-180" aria-hidden />{t.back}</Button>
    <div className="history-card grid gap-4 p-5 sm:p-6">
      <h1 id="adjustment-title" className="text-2xl font-bold">{t.adjustmentDetails}</h1>
      {error != null ? <div className="grid gap-2">
        <p role="alert">{error === "not-found" ? t.adjustmentNotFound : errorMessage(error, lang)}</p>
        {error !== "not-found" && <Button variant="outline" className="justify-self-start" onClick={refresh}>{t.retry}</Button>}
      </div> : !entry ? <p role="status">{t.loading}</p> : <>
        <div className="grid min-w-0 gap-2 rounded-xl bg-sage-soft p-4">
          <bdi className="font-semibold [overflow-wrap:anywhere]">{entry.wallet.name}</bdi>
          <Amount value={entry.originalAmount} currency={entry.currency} signDisplay="always" className={`${moneyClass} text-lg`} />
        </div>
        <dl className="grid divide-y divide-border text-sm">
          {[...adjustmentFields(entry, lang), { label: t.recorder, value: parentName(entry.recorder, lang) }].map(({ label, value }) =>
            <div key={label} className="flex flex-wrap justify-between gap-2 py-2"><dt>{label}</dt><dd className="min-w-0">{value}</dd></div>)}
        </dl>
        <HistoryPanel lang={lang} entries={entry.corrections.map(({ previous, ...correction }) => ({
          ...correction, values: [
            { label: t.adjustmentDifference, value: <Amount value={previous.originalAmount} currency={previous.currency} signDisplay="always" className={moneyClass} /> },
            ...adjustmentFields(previous, lang),
          ],
        }))} />
        {canManage && <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={onEdit}><Pencil size={16} aria-hidden />{t.editAdjustment}</Button>
          <DeleteAdjustmentAction entry={entry} lang={lang} onDeleted={onDeleted} onRefresh={refresh} />
        </div>}
        {editing && canManage && <AdjustmentForm source={{ entry }} lang={lang} onClose={() => { refresh(); onCloseEdit(); }} onSaved={onSaved} />}
      </>}
    </div>
  </section>;
}
