import { ArrowLeftRight } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import type { Language } from "../../../shared/expenses.ts";
import { latinDigits, parseExchangeRate } from "../../../shared/money.ts";
import { api, failureCode } from "../../lib/api.ts";
import { copy, errorMessage } from "../../i18n/copy.ts";
import { ExchangeRate } from "../../components/Amount.tsx";
import { ActionErrorDialog, useActionFeedback } from "../../components/ActionFeedback.tsx";
import { Button, Input } from "../../components/ui.tsx";
import { useWorkspaceExchangeRate } from "./useWorkspaceExchangeRate.ts";
import { ReferenceRateStatus } from "./ReferenceRateStatus.tsx";

function exchangeRateWriteUncertain(code: unknown) {
  return !["rate", "request", "forbidden", "sign-in"].includes(String(code));
}

export function WorkspaceExchangeRateSettings({ lang, isOwner }: { lang: Language; isOwner: boolean }) {
  const t = copy[lang];
  const reference = useWorkspaceExchangeRate();
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const [failure, setFailure] = useState<{ code: unknown } | null>(null);
  const [needsReview, setNeedsReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const { showSuccess } = useActionFeedback();
  const rate = parseExchangeRate(draft ?? reference.rate);
  const uncertain = failure !== null && exchangeRateWriteUncertain(failure.code);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isOwner || submitting.current || needsReview || reference.loading || reference.error != null) return;
    if (rate === null) { setInvalid(true); return; }
    submitting.current = true;
    setBusy(true);
    setInvalid(false);
    try {
      const saved = await api.changeWorkspaceExchangeRate(rate);
      reference.setRate(saved.rate);
      setDraft(null);
      showSuccess({ title: t.exchangeRateSaved, detail: <><ExchangeRate value={saved.rate} /> · {t.referenceRate}</> });
    } catch (error) {
      const code = failureCode(error);
      setFailure({ code });
      if (code === "rate") setInvalid(true);
      if (exchangeRateWriteUncertain(code)) setNeedsReview(true);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  function review() {
    reference.refresh();
    setNeedsReview(false);
    setFailure(null);
  }

  return <section className="page-card members-card grid gap-4 p-5 sm:p-6" aria-labelledby="exchange-rate-title">
    <div className="flex items-start gap-3">
      <span className="history-empty-icon grid size-11 shrink-0 place-items-center rounded-2xl"><ArrowLeftRight size={20} strokeWidth={1.8} aria-hidden /></span>
      <div className="min-w-0">
        <h2 id="exchange-rate-title" className="text-xl font-semibold">{t.workspaceExchangeRate}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t.referenceRateDetail}</p>
      </div>
    </div>
    {reference.rate !== null && <dl className="grid gap-1 rounded-xl bg-gold-soft p-3">
      <dt className="text-sm text-muted-foreground">{t.currentReferenceRate}</dt>
      <dd className="text-lg font-semibold"><span dir="ltr" className="money"><ExchangeRate value={reference.rate} /> LBP / USD</span></dd>
    </dl>}
    <ReferenceRateStatus lang={lang} reference={reference} />
    {isOwner ? <form className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]" onSubmit={save} noValidate>
      <div className="grid min-w-0 gap-1.5">
        <label className="grid min-w-0 gap-1.5 text-sm font-semibold">{t.referenceRate}
          <Input className="money rounded-xl font-normal" dir="ltr" inputMode="decimal" autoComplete="off" maxLength={64}
            value={draft ?? reference.rate ?? ""} disabled={busy} aria-invalid={invalid} aria-describedby={invalid ? "reference-rate-error" : undefined}
            onChange={event => { setDraft(latinDigits(event.target.value)); setInvalid(false); }} />
        </label>
        {invalid && <span id="reference-rate-error" role="alert" className="text-sm text-destructive">{errorMessage("rate", lang)}</span>}
      </div>
      {needsReview ? <Button variant="outline" className="rounded-full" onClick={review}>{t.reviewReferenceRate}</Button> :
        <Button type="submit" className="rounded-full" disabled={busy || reference.loading || reference.error != null || reference.rate === null || rate === reference.rate}>{busy ? t.saving : t.saveReferenceRate}</Button>}
    </form> : <p className="text-sm text-muted-foreground">{t.referenceRateOwnerOnly}</p>}
    {failure && <ActionErrorDialog lang={lang} title={uncertain ? t.exchangeRateSaveUncertain : t.exchangeRateSaveFailed}
      description={uncertain ? t.exchangeRateReviewDetail : errorMessage(failure.code, lang)} onDismiss={() => setFailure(null)}
      actions={<><Button variant="outline" onClick={() => setFailure(null)}>{t.backToDraft}</Button>
        {uncertain && <Button onClick={review}>{t.reviewReferenceRate}</Button>}</>} />}
  </section>;
}
