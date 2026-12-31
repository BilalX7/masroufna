import { AlertCircle, AlertTriangle, Trash2 } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { Language } from "../../shared/expenses.ts";
import { balanceWarning, failureCode } from "../lib/api.ts";
import type { ProjectedWalletBalance } from "../../shared/wallets.ts";
import { WalletBalanceReview } from "../features/wallets/WalletBalanceReview.tsx";
import { Button } from "./ui.tsx";
import { copy, errorMessage } from "../i18n/copy.ts";
import { cn } from "../lib/utils.ts";
import { useActionFeedback } from "./ActionFeedback.tsx";

const actionMotion = "motion-safe:transition-transform motion-safe:active:scale-95";

export function DeleteRecordAction<Result>({ lang, iconOnly = false, disabled = false, triggerLabel, labels, summary, note, onConfirm, onDeleted, onRefresh, feedback, failureDetail }: {
  lang: Language; iconOnly?: boolean; disabled?: boolean; triggerLabel?: string;
  labels: { action: string; title: string; effect: string; conflict: string; notFound?: string; refresh?: string; forbidden?: string };
  summary: ReactNode; note: string | null;
  onConfirm: (confirmedBalances?: ProjectedWalletBalance[]) => Promise<Result>; onDeleted: (result: Result) => void; onRefresh: () => void;
  failureDetail?: { knownCodes: string[]; render: (failure: unknown) => ReactNode };
  feedback?: { successTitle: string; reviewKey: number | string; lookup: () => Promise<number | string> };
}) {
  const t = copy[lang];
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const { showSuccess, dismissSuccess } = useActionFeedback();
  const [detail, setDetail] = useState<ReactNode>(null);
  const [error, setError] = useState<unknown>(null);
  const [uncertain, setUncertain] = useState(false);
  const [reviewError, setReviewError] = useState<unknown>(null);
  const [warning, setWarning] = useState<ProjectedWalletBalance[] | null>(null);
  const [reviewed, setReviewed] = useState<{ summary: ReactNode; note: string | null; confirm: typeof onConfirm; feedback: typeof feedback } | null>(null);
  const stale = error === "conflict" || error === "not-found" || error === "review-missing";
  const sharedFeedback = Boolean(feedback);
  useEffect(() => {
    if (!sharedFeedback || !dialog.current?.open) return;
    if (error !== null) heading.current?.focus();
    else cancelButton.current?.focus();
  }, [sharedFeedback, error]);
  const reviewedNote = reviewed ? reviewed.note : note;

  function open() {
    setError(null);
    setDetail(null);
    setWarning(null);
    setUncertain(false);
    setReviewError(null);
    setReviewed({ summary, note, confirm: onConfirm, feedback });
    if (feedback) dismissSuccess();
    dialog.current?.showModal();
  }

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await perform();
  }

  async function perform(confirmedBalances?: ProjectedWalletBalance[]) {
    if (submitting.current || stale || disabled || !reviewed || (feedback && error !== null)) return;
    submitting.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await reviewed.confirm(confirmedBalances);
      if (!active.current) return;
      setWarning(null);
      dialog.current?.close();
      if (reviewed.feedback) {
        const restored = result && typeof result === "object" && "restoredWallets" in result && Array.isArray(result.restoredWallets) ? result.restoredWallets : [];
        showSuccess({ title: reviewed.feedback.successTitle, detail: <>{reviewed.summary}
          {restored.length > 0 && <p>{t.walletRestored} · <bdi>{restored.join(", ")}</bdi></p>}</> });
      }
      onDeleted(result);
    } catch (failure) {
      if (active.current) {
        const balances = balanceWarning(failure);
        if (balances) { setWarning(balances); return; }
        setWarning(null);
        const code = failureCode(failure);
        setError(code);
        setDetail(failureDetail?.render(failure));
        setUncertain(![...(failureDetail?.knownCodes ?? []), "conflict", "not-found", "forbidden", "sign-in", "request"].includes(String(code)));
      }
    } finally {
      submitting.current = false;
      if (active.current) setBusy(false);
    }
  }

  async function reviewCurrent() {
    const check = reviewed?.feedback;
    if (!check || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setReviewError(null);
    try {
      const currentKey = await check.lookup();
      if (!active.current) return;
      setUncertain(false);
      setError(currentKey === check.reviewKey ? null : "conflict");
    } catch (failure) {
      if (!active.current) return;
      const code = failureCode(failure);
      if (code === "not-found") { setUncertain(false); setError("review-missing"); }
      else setReviewError(code);
    } finally {
      submitting.current = false;
      if (active.current) setBusy(false);
    }
  }

  const operationError = feedback && error !== null;
  const contextualError = (code: unknown) => code === "forbidden" && labels.forbidden ? labels.forbidden : errorMessage(code, lang);
  const issue = uncertain ? t.deleteUncertainDetail : error === "conflict" ? labels.conflict : error === "review-missing" ? t.currentRecordMissing : error === "not-found" ? labels.notFound ?? t.currentRecordMissing : contextualError(error);

  return <>
    <Button variant={iconOnly ? "ghost" : "outline"} className={cn(actionMotion, "text-destructive", iconOnly ? "size-11 p-0" : "rounded-full")}
      aria-label={triggerLabel ?? (iconOnly ? labels.action : undefined)} title={iconOnly ? labels.action : undefined} disabled={disabled}
      aria-haspopup="dialog" onClick={open}>
      <Trash2 size={17} strokeWidth={1.8} aria-hidden />{!iconOnly && labels.action}
    </Button>
    <dialog
      ref={dialog}
      role={feedback ? "alertdialog" : undefined}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-effect`}
      onCancel={event => { if (submitting.current) event.preventDefault(); }}
      onClose={() => {
        if (dialog.current?.open) return;
        setReviewed(null);
        if (stale || (feedback && uncertain)) onRefresh();
      }}
      data-warning={feedback && !operationError ? "true" : undefined}
      className={feedback ? "action-feedback-dialog" : "fixed inset-0 m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-md overflow-y-auto rounded-3xl border border-border bg-background p-5 text-foreground shadow-xl backdrop:bg-foreground/80 sm:p-6"}
    >
      {feedback && <span className="action-feedback-icon" aria-hidden="true">{operationError ? <AlertCircle strokeWidth={2.1} /> : <AlertTriangle strokeWidth={2.1} />}</span>}
      <h2 ref={heading} tabIndex={feedback ? -1 : undefined} id={`${id}-title`} className={feedback ? "action-feedback-title" : "text-center text-xl font-semibold sm:text-start"}>{operationError ? (uncertain || error === "review-missing" ? t.deleteUncertain : t.deleteFailed) : labels.title}</h2>
      <p id={`${id}-effect`} className={feedback ? "action-feedback-detail" : "mt-2 text-center text-sm text-muted-foreground sm:text-start"}>{operationError ? issue : labels.effect}</p>
      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-3 rounded-xl bg-muted px-3 py-2">
        {reviewed?.summary ?? summary}
      </div>
      {operationError && detail}
      <form className="mt-4 grid gap-4" noValidate onSubmit={confirm}>
        {reviewedNote && <p dir="auto" className="whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{reviewedNote}</p>}
        {!feedback && error != null && <p role="alert" className="text-sm text-destructive">
          {error === "conflict" ? labels.conflict : error === "not-found" && labels.notFound ? labels.notFound : errorMessage(error, lang)}
        </p>}
        {reviewError !== null && <p role="alert" className="text-sm text-destructive">{contextualError(reviewError)}</p>}
        <div className={feedback ? "action-feedback-actions" : "flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end"}>
          <Button ref={cancelButton} autoFocus={sharedFeedback} variant="outline" className={cn("rounded-full", actionMotion)} disabled={busy} onClick={() => dialog.current?.close()}>
            {stale && feedback ? labels.refresh ?? t.viewCurrentRecord : stale && labels.refresh ? labels.refresh : t.cancel}
          </Button>
          {operationError ? (uncertain ? <Button disabled={busy} onClick={reviewCurrent}>{busy ? t.loading : t.reviewCurrentRecord}</Button> : !stale && <Button disabled={busy} onClick={() => setError(null)}>{t.backToConfirmation}</Button>) :
          <Button type="submit" variant="destructive" className={cn("rounded-full", actionMotion)} disabled={busy || stale || disabled}>
            {busy ? t.deleting : labels.action}
          </Button>}
        </div>
      </form>
    </dialog>
    {warning && <WalletBalanceReview lang={lang} balances={warning} busy={busy}
      onCancel={() => setWarning(null)} onConfirm={() => void perform(warning)} />}
  </>;
}
