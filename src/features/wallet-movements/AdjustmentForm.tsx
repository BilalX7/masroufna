import { X } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import { adjustmentDifference, type Adjustment, type AdjustmentPreview } from "../../../shared/adjustments.ts";
import { dateToday, isCalendarDate } from "../../../shared/calendar.ts";
import { expenseNoteMaxLength, type Language } from "../../../shared/expenses.ts";
import { latinDigits, parseOpeningBalance } from "../../../shared/money.ts";
import type { ProjectedWalletBalance, Wallet } from "../../../shared/wallets.ts";
import { api, ApiError, balanceWarning, failureCode } from "../../lib/api.ts";
import { ActionFeedbackDialog, useActionFeedback } from "../../components/ActionFeedback.tsx";
import { Amount } from "../../components/Amount.tsx";
import { Button, Input, Textarea } from "../../components/ui.tsx";
import { useModalDialog } from "../../components/useModalDialog.ts";
import { copy, errorMessage } from "../../i18n/copy.ts";
import { HistoryDate } from "../transactions/HistoryLedger.tsx";
import { WalletBalanceReview } from "../wallets/WalletBalanceReview.tsx";

function refreshedPreview(error: unknown): AdjustmentPreview | null {
  if (!(error instanceof ApiError) || error.code !== "adjustment-stale") return null;
  const preview = error.preview as Partial<AdjustmentPreview> | undefined;
  if (!preview || typeof preview.balance !== "string" || !/^-?\d+(?:\.\d{1,2})?$/.test(preview.balance) ||
    (preview.currency !== "USD" && preview.currency !== "LBP") || !isCalendarDate(preview.date)) return null;
  return { balance: preview.balance, currency: preview.currency, date: preview.date };
}

type FormSource = { wallet: Wallet } | { entry: Adjustment };
type FieldError = "adjustment-count" | "adjustment-reason" | "adjustment-zero";

export function AdjustmentForm({ source, lang, onClose, onSaved }: {
  source: FormSource; lang: Language; onClose: () => void; onSaved: (entry: Adjustment) => void;
}) {
  const t = copy[lang];
  const id = useId();
  const initialEntry = "entry" in source ? source.entry : undefined;
  const [wallet, setWallet] = useState(() => "wallet" in source ? source.wallet : source.entry.wallet);
  const [baseline, setBaseline] = useState(initialEntry);
  const [preview, setPreview] = useState<AdjustmentPreview>(() => "wallet" in source ?
    { balance: source.wallet.balance, currency: source.wallet.currency, date: dateToday() } :
    { balance: source.entry.priorBalance, currency: source.entry.currency, date: source.entry.effectiveDate });
  const [count, setCount] = useState(initialEntry?.countedAmount ?? "");
  const [reason, setReason] = useState(initialEntry?.reason ?? "");
  const [fieldError, setFieldError] = useState<FieldError | null>(null);
  const [failure, setFailure] = useState<{ code: unknown; review: boolean } | null>(null);
  const [failureOpen, setFailureOpen] = useState(false);
  const [reviewError, setReviewError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [warning, setWarning] = useState<ProjectedWalletBalance[] | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const submission = useRef(crypto.randomUUID());
  const { showSuccess } = useActionFeedback();
  const dialog = useModalDialog(() => { if (!pending.current && !failureOpen && !stale && !warning) onClose(); });
  const amount = parseOpeningBalance(count);
  const difference = amount === null ? null : adjustmentDifference(amount, preview.balance);
  const countError = fieldError === "adjustment-count" || fieldError === "adjustment-zero" ? fieldError : null;

  function finish(entry: Adjustment & { restoredWallets?: string[] }) {
    showSuccess({ title: initialEntry ? t.adjustmentCorrected : t.adjustmentSaved, detail: <>
      <Amount value={entry.originalAmount} currency={entry.currency} signDisplay="always" className="money" />
      {!!entry.restoredWallets?.length && <> · {t.walletRestored} <bdi>{entry.restoredWallets.join(" · ")}</bdi></>}
    </> });
    onSaved(entry);
  }

  async function save(confirmedBalances?: ProjectedWalletBalance[]) {
    if (pending.current || failure || stale) return;
    if (amount === null) { setFieldError("adjustment-count"); return; }
    if (!reason.trim()) { setFieldError("adjustment-reason"); return; }
    const draft = { countedAmount: amount, reason: reason.trim() };
    pending.current = true;
    setBusy(true);
    setWarning(null);
    try {
      const saved = baseline ?
        await api.correctAdjustment(baseline.id, { ...draft, revision: baseline.revision, confirmedBalances }) :
        await api.recordAdjustment({ ...draft, walletId: wallet.id, currency: preview.currency,
          reviewedBalance: preview.balance, reviewedOn: preview.date }, submission.current);
      finish(saved);
    } catch (cause) {
      const updated = refreshedPreview(cause);
      const balances = balanceWarning(cause);
      const code = failureCode(cause);
      if (updated) {
        setPreview(updated);
        setStale(true);
      } else if (balances) {
        setWarning(balances);
      } else if (code === "adjustment-count" || code === "adjustment-reason" || code === "adjustment-zero") {
        setFieldError(code);
      } else {
        setReviewError(null);
        setFailure({ code, review: ["unavailable", "conflict", "wallet-unavailable", "adjustment-submission-used"].includes(String(code)) });
        setFailureOpen(true);
      }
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
      if (baseline) {
        const latest = await api.adjustment(baseline.id);
        if (latest.revision > baseline.revision && latest.countedAmount === amount && latest.reason === reason.trim()) {
          finish(latest);
          return;
        }
        if (baseline.revision !== latest.revision) {
          if (amount === baseline.countedAmount) setCount(latest.countedAmount);
          if (reason.trim() === baseline.reason) setReason(latest.reason);
          setNotice(t.adjustmentReviewLatest);
        } else setNotice(t.adjustmentUpdated);
        setBaseline(latest);
        setWallet(latest.wallet);
      } else {
        try {
          finish(await api.lookupAdjustmentSubmission(submission.current));
          return;
        } catch (cause) {
          if (failureCode(cause) !== "not-found") throw cause;
        }
        const latest = await api.wallet(wallet.id);
        if (latest.archived) throw new ApiError("wallet-unavailable");
        setWallet(latest);
        setPreview({ balance: latest.balance, currency: latest.currency, date: dateToday() });
        setNotice(t.adjustmentUpdated);
      }
      setFailure(null);
      setFailureOpen(false);
    } catch (cause) {
      setReviewError(failureCode(cause));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function dismissStale() {
    setNotice(t.adjustmentUpdated);
    setStale(false);
  }

  function dismissFailure() {
    setFailureOpen(false);
    if (!failure?.review) setFailure(null);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (failure) return;
    void save();
  }

  const title = baseline ? t.editAdjustment : t.reconcileWallet;
  const money = (value: string, signed = false) =>
    <Amount value={value} currency={preview.currency} signDisplay={signed ? "exceptZero" : "auto"}
      className="money font-semibold whitespace-normal [overflow-wrap:anywhere]" />;

  return <>
    <dialog {...dialog} className="expense-dialog" aria-labelledby={`${id}-title`}>
      <div className="expense-dialog-body grid gap-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id={`${id}-title`} className="text-xl font-semibold">{title}</h2>
          <Button variant="ghost" className="expense-dialog-close" aria-label={t.close} disabled={busy} onClick={onClose}><X size={18} aria-hidden /></Button>
        </div>
        <div className="money-entry grid gap-2">
          <bdi className="font-semibold [overflow-wrap:anywhere]">{wallet.name}</bdi>
          <div className="flex flex-wrap justify-between gap-2 text-sm">
            <span>{baseline ? t.adjustmentPrior : t.adjustmentCurrent}</span>{money(preview.balance)}
          </div>
          <div className="flex flex-wrap justify-between gap-2 text-sm">
            <span>{t.adjustmentDate}</span><HistoryDate value={preview.date} lang={lang} />
          </div>
        </div>
        <form className="grid gap-4" noValidate onSubmit={handleSubmit}>
          {notice && <p role="status" className="rounded-xl bg-gold-soft p-3 text-sm">{notice}</p>}
          <fieldset disabled={busy || Boolean(failure)} className="grid min-w-0 gap-4">
            <label className="grid gap-1.5 text-sm font-semibold">
              <span>{t.adjustmentCount} · <bdi>{preview.currency}</bdi></span>
              <Input required aria-invalid={Boolean(countError)} aria-describedby={countError ? `${id}-count` : undefined}
                dir="ltr" className="money" inputMode="decimal" maxLength={64} value={count}
                onChange={event => { setCount(latinDigits(event.target.value)); setFieldError(null); }} />
              {countError && <span id={`${id}-count`} className="text-destructive">{errorMessage(countError, lang)}</span>}
            </label>
            <label className="grid gap-1.5 text-sm font-semibold">{t.adjustmentReason}
              <Textarea required aria-invalid={fieldError === "adjustment-reason"}
                aria-describedby={fieldError === "adjustment-reason" ? `${id}-reason` : undefined}
                dir="auto" maxLength={expenseNoteMaxLength} value={reason}
                onChange={event => { setReason(event.target.value); setFieldError(null); }} />
              {fieldError === "adjustment-reason" && <span id={`${id}-reason`} className="text-destructive">{errorMessage(fieldError, lang)}</span>}
            </label>
          </fieldset>
          {difference !== null && <p className="flex flex-wrap justify-between gap-2 rounded-xl bg-muted p-3 text-sm">
            {t.adjustmentDifference} {money(difference, true)}
          </p>}
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" disabled={busy} onClick={onClose}>{t.cancel}</Button>
            {failure ? <Button className="flex-1 rounded-full" onClick={() => setFailureOpen(true)}>{t.adjustmentReview}</Button> :
              <Button type="submit" className="flex-1 rounded-full" disabled={busy}>{busy ? t.saving : baseline ? t.saveCorrection : t.adjustmentSave}</Button>}
          </div>
        </form>
      </div>
    </dialog>
    {stale && <ActionFeedbackDialog lang={lang} warning title={t.adjustmentUpdated}
      description={errorMessage("adjustment-stale", lang)} onDismiss={dismissStale}
      actions={<Button onClick={dismissStale}>{t.backToDraft}</Button>}>
      <div className="mt-3 grid gap-2 rounded-xl bg-gold-soft p-3 text-sm">
        <p className="flex flex-wrap justify-between gap-2">{t.adjustmentCurrent} {money(preview.balance)}</p>
        {difference !== null && <p className="flex flex-wrap justify-between gap-2">{t.adjustmentDifference} {money(difference, true)}</p>}
      </div>
    </ActionFeedbackDialog>}
    {warning && <WalletBalanceReview lang={lang} balances={warning} busy={busy}
      onConfirm={() => void save(warning)} onCancel={() => setWarning(null)} />}
    {failure && failureOpen && <ActionFeedbackDialog lang={lang} title={t.adjustmentFailure}
      description={errorMessage(failure.code, lang)} pending={busy} onDismiss={dismissFailure}
      actions={<>
        <Button variant="outline" disabled={busy} onClick={dismissFailure}>{t.backToDraft}</Button>
        {failure.review && <Button disabled={busy} onClick={() => void review()}>{t.adjustmentReview}</Button>}
      </>}>
      {failure.review && <p className="mt-3 text-sm">{t.adjustmentReviewHelp}</p>}
      {reviewError != null && <p role="alert" className="mt-3 text-sm text-destructive">{errorMessage(reviewError, lang)}</p>}
    </ActionFeedbackDialog>}
  </>;
}
