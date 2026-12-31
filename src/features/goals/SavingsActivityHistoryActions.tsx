import { useId, useRef, useState, type FormEvent } from "react";
import type { Language } from "../../../shared/expenses.ts";
import { validateSavingsActivity, type SavingsActivity, type SavingsContributionReview, type SavingsReleaseConflict } from "../../../shared/savings-goals.ts";
import { api, ApiError, failureCode } from "../../lib/api.ts";
import { copy, errorMessage, numberText, readableDateTime } from "../../i18n/copy.ts";
import { HistoryPanel } from "../transactions/CorrectionHistory.tsx";
import { DeleteRecordAction } from "../../components/DeleteRecordAction.tsx";
import { ActionErrorDialog, useActionFeedback } from "../../components/ActionFeedback.tsx";
import { Amount } from "../../components/Amount.tsx";
import { Button, Input, Select } from "../../components/ui.tsx";
import { useModalDialog } from "../../components/useModalDialog.ts";

export function SavingsActivityDate({ value, lang }: { value: string; lang: Language }) {
  return <time dateTime={value} dir="ltr" className="money">
    <bdi dir={lang === "ar" ? "rtl" : "ltr"}>{readableDateTime(value, lang)}</bdi>
  </time>;
}

function ActivitySummary({ entry, lang }: { entry: SavingsReleaseConflict; lang: Language }) {
  return <>
    <div className="grid min-w-0 text-sm">
      <bdi className="font-semibold [overflow-wrap:anywhere]">{entry.wallet.name}</bdi>
      <SavingsActivityDate value={entry.recordedAt} lang={lang} />
    </div>
    <Amount value={entry.amount} currency={entry.currency} className="money font-semibold" />
  </>;
}

function BlockingRelease({ failure, lang, onView }: { failure: unknown; lang: Language; onView: (id: string) => void }) {
  if (!(failure instanceof ApiError) || failure.code !== "savings-release-conflict" || !failure.release) return null;
  const release = failure.release as SavingsReleaseConflict;
  return <div className="mt-3 rounded-xl bg-muted p-3 text-start text-sm">
    <p className="mb-1 font-semibold">{copy[lang].goalConflictingRelease}</p>
    <div className="flex flex-wrap justify-between gap-2"><ActivitySummary entry={release} lang={lang} /></div>
    <Button variant="outline" className="mt-2 rounded-full" onClick={event => {
      event.currentTarget.closest("dialog")?.close();
      onView(release.id);
    }}>{copy[lang].goalViewConflictingRelease}</Button>
  </div>;
}

export function SavingsActivityCorrections({ entry, lang }: { entry: SavingsActivity; lang: Language }) {
  const t = copy[lang];
  return <HistoryPanel lang={lang} entries={entry.corrections.map(({ previousValues, ...correction }) => ({
    ...correction,
    values: [
      ...(previousValues.amount ? [{ label: entry.kind === "release" ? t.goalReleaseAmount : t.goalContributionAmount, value: <Amount value={previousValues.amount} currency={entry.currency} /> }] : []),
      ...(previousValues.wallet ? [{ label: t.wallet, value: <bdi className="[overflow-wrap:anywhere]">{previousValues.wallet.name}</bdi> }] : []),
    ],
  }))} />;
}

export function DeleteSavingsActivity({ goalId, entry, lang, disabled, onDeleted, onRefresh, onViewRelease }: {
  goalId: string; entry: SavingsActivity; lang: Language; disabled: boolean; onDeleted: () => void; onRefresh: () => void; onViewRelease: (id: string) => void;
}) {
  const t = copy[lang];
  const kind = entry.kind === "release" ? t.goalReleaseEntry : t.goalContributionEntry;
  return <DeleteRecordAction lang={lang} iconOnly disabled={disabled} labels={{
    action: t.goalDeleteActivity, title: t.goalDeleteActivityConfirm, effect: t.goalDeleteActivityEffect,
    conflict: t.goalActivityCorrectionStale,
  }} note={null} summary={<div className="grid w-full gap-2 text-sm">
    <p className="font-semibold">{kind}</p>
    <div className="flex flex-wrap justify-between gap-2"><ActivitySummary entry={entry} lang={lang} /></div>
    <p>{t.goalActivityCorrections} <bdi dir="ltr" className="money font-semibold">{numberText(String(entry.corrections.length), {}, lang)}</bdi></p>
  </div>} onConfirm={() => api.deleteSavingsActivity(goalId, entry.id, entry.revision)}
    onDeleted={onDeleted} onRefresh={onRefresh}
    failureDetail={{ knownCodes: ["savings-release-conflict", "savings-activity-capacity", "wallet-unavailable"],
      render: failure => <BlockingRelease failure={failure} lang={lang} onView={onViewRelease} /> }}
    feedback={{ successTitle: t.goalActivityDeleted, reviewKey: entry.revision,
      lookup: async () => {
        const latest = await api.savingsActivity(goalId);
        const current = latest.activity.find(item => item.id === entry.id);
        if (!current) throw new ApiError("not-found");
        return current.revision;
      } }} />;
}

export function CorrectSavingsActivity({ goalId, initialEntry, wallets, lang, visible, onClose, onRefresh, onViewRelease }: {
  goalId: string; initialEntry: SavingsActivity; wallets: SavingsContributionReview["wallets"]; lang: Language;
  visible: boolean; onClose: () => void; onRefresh: () => void; onViewRelease: (id: string) => void;
}) {
  const t = copy[lang];
  const title = useId();
  const { showSuccess } = useActionFeedback();
  const [entry, setEntry] = useState(initialEntry);
  const [choices, setChoices] = useState(wallets);
  const [walletId, setWalletId] = useState(entry.wallet.id);
  const [amount, setAmount] = useState(entry.amount);
  const [fieldError, setFieldError] = useState<"wallet-required" | "amount" | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [reviewError, setReviewError] = useState<unknown>(null);
  const [needsReview, setNeedsReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const submission = useRef<{ input: string; key: string } | null>(null);
  const dialog = useModalDialog(close, visible);
  const releasing = entry.kind === "release";
  const options = choices.some(wallet => wallet.id === entry.wallet.id) ? choices : [entry.wallet, ...choices];

  function close() {
    if (pending.current) return;
    dialog.ref.current?.close();
    onClose();
  }

  function saved(corrected: SavingsActivity) {
    dialog.ref.current?.close();
    onClose();
    onRefresh();
    showSuccess({ title: t.goalActivityCorrected, detail: <ActivitySummary entry={corrected} lang={lang} /> });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || needsReview) return;
    const parsed = validateSavingsActivity({ walletId, amount, currency: entry.currency });
    if (!parsed.value || !options.some(wallet => wallet.id === walletId)) {
      setFieldError(parsed.error === "amount" ? "amount" : "wallet-required");
      return;
    }
    if (parsed.value.amount === entry.amount && walletId === entry.wallet.id) { close(); return; }
    pending.current = true;
    setBusy(true);
    try {
      const draft = { ...parsed.value, revision: entry.revision };
      const input = JSON.stringify(draft);
      if (submission.current?.input !== input) submission.current = { input, key: crypto.randomUUID() };
      saved(await api.correctSavingsActivity(goalId, entry.id, draft, submission.current.key));
    } catch (failure) {
      const code = failureCode(failure);
      setNeedsReview(code === "unavailable" || code === "conflict" || code === "not-found");
      setError(failure);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  async function review() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setReviewError(null);
    try {
      const latest = await api.savingsActivity(goalId);
      const current = latest.activity.find(item => item.id === entry.id);
      if (!current) throw new ApiError("not-found");
      if (submission.current && (await api.reviewSavingsCorrection(goalId, entry.id, submission.current.key)).saved) {
        saved(current);
        return;
      }
      setWalletId(value => value === entry.wallet.id ? current.wallet.id : value);
      setAmount(value => value === entry.amount ? current.amount : value);
      setEntry(current);
      setChoices(latest.wallets);
      onRefresh();
      setError(null);
      setNeedsReview(false);
    } catch (failure) {
      setReviewError(failureCode(failure));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  const code = failureCode(error);
  return <>
    <dialog {...dialog} className="expense-dialog" aria-labelledby={title}>
      <div className="expense-dialog-body grid gap-4">
        <h2 id={title} className="text-xl font-bold">{t.goalEditActivity} · {releasing ? t.goalReleaseEntry : t.goalContributionEntry}</h2>
        <div className="flex flex-wrap justify-between gap-2 rounded-xl bg-muted p-3"><ActivitySummary entry={entry} lang={lang} /></div>
        <form className="grid gap-4" noValidate onSubmit={save}>
          <label className="grid gap-1.5 text-sm font-semibold">
            {t.wallet}
            <Select className="rounded-xl" value={walletId} onChange={event => { setWalletId(event.target.value); setFieldError(null); }}
              disabled={busy} aria-invalid={fieldError === "wallet-required" || undefined}
              aria-describedby={fieldError === "wallet-required" ? `${title}-error` : undefined}>
              <option value="" disabled>{t.goalChooseWallet}</option>
              {options.map(wallet => <option key={wallet.id} value={wallet.id}>{wallet.name}</option>)}
            </Select>
            {fieldError === "wallet-required" && <span id={`${title}-error`} role="alert" className="text-destructive">{errorMessage(fieldError, lang)}</span>}
          </label>
          <label className="grid gap-1.5 text-sm font-semibold">
            {releasing ? t.goalReleaseAmount : t.goalContributionAmount}
            <Input className="money rounded-xl" dir="ltr" inputMode="decimal" value={amount} disabled={busy}
              onChange={event => { setAmount(event.target.value); setFieldError(null); }} aria-invalid={fieldError === "amount" || undefined}
              aria-describedby={fieldError === "amount" ? `${title}-error` : undefined} />
            {fieldError === "amount" && <span id={`${title}-error`} role="alert" className="text-destructive">{errorMessage(fieldError, lang)}</span>}
          </label>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" disabled={busy} onClick={close}>{t.cancel}</Button>
            {needsReview ? <Button disabled={busy} onClick={review}>{t.reviewRecords}</Button> :
              <Button type="submit" disabled={busy}>{busy ? t.saving : releasing ? t.goalSaveRelease : t.goalSaveContribution}</Button>}
          </div>
          {error == null && reviewError != null && <p role="alert" className="text-sm text-destructive">{errorMessage(reviewError, lang)}</p>}
        </form>
      </div>
    </dialog>
    {visible && error != null && <ActionErrorDialog lang={lang} title={t.goalActivityCorrectionFailed} pending={busy}
      description={code === "unavailable" ? t.goalActivityCorrectionUncertain : code === "conflict" ? t.goalActivityCorrectionStale : errorMessage(code, lang)}
      onDismiss={() => setError(null)} actions={<>
        <Button variant="outline" disabled={busy} onClick={() => setError(null)}>{t.backToDraft}</Button>
        {needsReview && <Button disabled={busy} onClick={review}>{t.reviewRecords}</Button>}
      </>}>
      <BlockingRelease failure={error} lang={lang} onView={id => { setError(null); onViewRelease(id); }} />
      {reviewError != null && <p role="alert" className="text-sm text-destructive">{errorMessage(reviewError, lang)}</p>}
    </ActionErrorDialog>}
  </>;
}
