import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Minus, Pencil, Plus, X } from "lucide-react";
import type { Language } from "../../../shared/expenses.ts";
import { compareAmounts } from "../../../shared/money.ts";
import { validateSavingsActivity, type SavingsActivity, type SavingsActivityKind, type SavingsActivityEntry, type SavingsContributionReview, type SavingsGoal } from "../../../shared/savings-goals.ts";
import { api, failureCode, invalidateWalletOverview } from "../../lib/api.ts";
import { copy, errorMessage, numberText, parentName } from "../../i18n/copy.ts";
import { ActionErrorDialog } from "../../components/ActionFeedback.tsx";
import { subscribeToSavingsRefresh } from "./savings-refresh.ts";
import { CorrectSavingsActivity, DeleteSavingsActivity, SavingsActivityCorrections, SavingsActivityDate } from "./SavingsActivityHistoryActions.tsx";
import { SavingsShortfalls } from "./SavingsShortfalls.tsx";
import { Amount } from "../../components/Amount.tsx";
import { ChoicePills } from "../../components/ChoicePills.tsx";
import { useModalDialog } from "../../components/useModalDialog.ts";
import { Button, Input, Select } from "../../components/ui.tsx";

export function SavingsGoalActivity({ scope, goal, lang, canManage, onClose, onSaved }: {
  scope: string; goal: SavingsGoal; lang: Language; canManage: boolean;
  onClose: () => void; onSaved: (entry: SavingsActivityEntry & Pick<SavingsActivity, "kind">) => void;
}) {
  const t = copy[lang];
  const title = useId();
  const historyHeading = useRef<HTMLHeadingElement>(null);
  const submissionStorage = (kind: SavingsActivityKind) => `masroufna-pending-${kind}:${scope}:${goal.id}`;
  const [kind, setKind] = useState<SavingsActivityKind>(() => canManage && sessionStorage.getItem(submissionStorage("release")) ? "release" : "contribution");
  const storageKey = submissionStorage(kind);
  const [pendingSubmission] = useState(() => canManage ? sessionStorage.getItem(storageKey) : null);
  const [viewingRelease, setViewingRelease] = useState<string | null>(null);
  const [correction, setCorrection] = useState<SavingsActivity | null>(null);
  const [activity, setActivity] = useState<SavingsContributionReview | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const [walletId, setWalletId] = useState("");
  const [amount, setAmount] = useState("");
  const [fieldError, setFieldError] = useState<"wallet-required" | "amount" | "contribution-capacity" | "release-exceeds-earmark" | null>(null);
  const [saveError, setSaveError] = useState<unknown>(pendingSubmission ? "unavailable" : null);
  const [reviewError, setReviewError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [needsReview, setNeedsReview] = useState(Boolean(pendingSubmission));
  const [submissionId, setSubmissionId] = useState(() => pendingSubmission ?? crypto.randomUUID());
  const wasUncertain = useRef(Boolean(pendingSubmission));
  const pending = useRef(false);
  const dialog = useModalDialog(close);

  useEffect(() => {
    const controller = new AbortController();
    api.savingsActivity(goal.id, controller.signal).then(latest => {
      if (controller.signal.aborted) return;
      setActivity(latest);
      setLoadError(null);
    }, failure => {
      if (!controller.signal.aborted) setLoadError(failureCode(failure));
    });
    const unsubscribe = subscribeToSavingsRefresh(() => {
      if (pending.current) return;
      controller.abort();
      setAttempt(value => value + 1);
    });
    return () => {
      controller.abort();
      unsubscribe();
    };
  }, [goal.id, attempt]);

  useEffect(() => {
    if (!viewingRelease) return;
    const frame = requestAnimationFrame(() => document.getElementById(`${title}-entry-${viewingRelease}`)?.focus());
    return () => cancelAnimationFrame(frame);
  }, [title, viewingRelease]);

  const releasing = kind === "release";
  const choices = releasing
    ? activity?.earmarks.map(({ wallet, amount }) => ({ ...wallet, available: amount })) ?? []
    : activity?.wallets ?? [];
  const selected = choices.find(wallet => wallet.id === walletId);
  const amountAvailable = choices.some(wallet => wallet.available !== "0");
  const { limitError, conflictError, submissionUsed, SaveIcon, availableLabel, amountLabel, saveLabel, failedLabel, uncertainLabel } = releasing ? {
    limitError: "release-exceeds-earmark", conflictError: "release-conflict", submissionUsed: "release-submission-used",
    SaveIcon: Minus, availableLabel: t.goalCanRelease, amountLabel: t.goalReleaseAmount, saveLabel: t.goalSaveRelease,
    failedLabel: t.goalReleaseFailed, uncertainLabel: t.goalReleaseUncertain,
  } as const : {
    limitError: "contribution-capacity", conflictError: "contribution-conflict", submissionUsed: "contribution-submission-used",
    SaveIcon: Plus, availableLabel: t.goalCanContribute, amountLabel: t.goalContributionAmount, saveLabel: t.goalSaveContribution,
    failedLabel: t.goalContributionFailed, uncertainLabel: t.goalContributionUncertain,
  } as const;

  function changeKind(next: SavingsActivityKind) {
    if (pending.current || kind === next) return;
    const key = sessionStorage.getItem(submissionStorage(next));
    setKind(next);
    setWalletId("");
    setAmount("");
    setFieldError(null);
    setSubmissionId(key ?? crypto.randomUUID());
    setNeedsReview(Boolean(key));
    setSaveError(key ? "unavailable" : null);
    setReviewError(null);
    wasUncertain.current = Boolean(key);
  }

  function close() {
    if (!pending.current) onClose();
  }

  function saved(entry: SavingsActivityEntry) {
    sessionStorage.removeItem(storageKey);
    onSaved({ ...entry, kind });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    if (needsReview) { setSaveError("unavailable"); return; }
    if (!activity) return;
    const validated = validateSavingsActivity({ amount, walletId, currency: activity.currency });
    if (validated.error !== undefined) {
      if (validated.error === "currency") setSaveError(validated.error);
      else setFieldError(validated.error);
      return;
    }
    if (!selected || selected.available === "0") { setFieldError("wallet-required"); return; }
    if (compareAmounts(validated.value.amount, selected.available) > 0) { setFieldError(limitError); return; }
    setFieldError(null);
    pending.current = true;
    setBusy(true);
    try {
      sessionStorage.setItem(storageKey, submissionId);
      saved(await api.recordSavingsActivity(goal.id, kind, validated.value, submissionId));
    } catch (failure) {
      const code = failureCode(failure);
      if (code === "unavailable") wasUncertain.current = true;
      else if (!wasUncertain.current) sessionStorage.removeItem(storageKey);
      setNeedsReview(code === "unavailable" || code === submissionUsed || code === "savings-submission-deleted");
      setSaveError(code);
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
      if (needsReview) {
        try {
          const entry = await api.reviewSavingsActivity(goal.id, kind, submissionId);
          if (entry) { saved(entry); return; }
        } catch (failure) {
          if (failureCode(failure) !== "savings-submission-deleted") throw failure;
          sessionStorage.removeItem(storageKey);
          wasUncertain.current = false;
          setSubmissionId(crypto.randomUUID());
        }
      }
      const latest = await api.savingsActivity(goal.id);
      if (latest.currency !== activity?.currency || (releasing && !latest.earmarks.some(({ wallet }) => wallet.id === walletId))) setWalletId("");
      setActivity(latest);
      setNeedsReview(false);
      setSaveError(null);
    } catch (failure) {
      setReviewError(failureCode(failure));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function fieldFeedback(field: "wallet" | "amount") {
    if (!fieldError || (fieldError === "wallet-required") !== (field === "wallet")) return null;
    return <p id={`${title}-${field}-error`} role="alert" className="text-sm text-destructive">{errorMessage(fieldError, lang)}</p>;
  }

  return <>
    <dialog {...dialog} className="expense-dialog" aria-labelledby={title}>
      <div className="expense-dialog-body grid gap-5">
        <header className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 id={title} className="text-xl font-bold">{t.goalActivity}</h2>
            <p dir="auto" className="mt-1 text-sm text-muted-foreground [overflow-wrap:anywhere]">{goal.name}</p>
          </div>
          <Button variant="ghost" className="rounded-full p-2" aria-label={t.close} disabled={busy} onClick={close}>
            <X size={20} strokeWidth={1.8} aria-hidden />
          </Button>
        </header>
        {loadError != null && <div role="alert" className="grid justify-items-start gap-2 rounded-xl bg-coral-soft p-3 text-sm">
          <p>{errorMessage(loadError, lang)}</p>
          <Button variant="outline" className="rounded-full" onClick={() => { setLoadError(null); setAttempt(value => value + 1); }}>{t.retry}</Button>
        </div>}
        {!activity && loadError == null && <p role="status">{t.loading}</p>}
        {activity && <>
          <SavingsShortfalls shortfalls={activity.shortfalls} lang={lang} />
          {canManage && <section className="grid gap-3 rounded-2xl bg-muted p-4" aria-labelledby={`${title}-contribute`}>
            <h3 id={`${title}-contribute`} className="sr-only">{t.goalActivityAction}</h3>
            <fieldset disabled={busy} className="min-w-0">
              <ChoicePills label={t.goalActivityAction} name={`${title}-action`} value={kind}
                choices={[{ value: "contribution", label: t.goalContribute }, { value: "release", label: t.goalRelease }]} onChange={changeKind} />
            </fieldset>
            {needsReview && saveError == null &&
              <Button variant="outline" className="justify-self-start rounded-full" onClick={() => setSaveError("unavailable")}>{t.reviewRecords}</Button>}
            {choices.length === 0 ? <p className="text-sm text-muted-foreground">{releasing ? t.goalNothingToRelease : t.goalFunding}</p> :
              <form onSubmit={submit} noValidate className="grid gap-3">
                <fieldset className="grid min-w-0 gap-3" disabled={busy || !amountAvailable}>
                  <div className="grid gap-1.5 text-sm">
                    <label htmlFor={`${title}-wallet`} className="font-semibold">{t.wallet}</label>
                    <Select id={`${title}-wallet`} className="rounded-xl" value={walletId}
                      onChange={event => { setWalletId(event.target.value); setFieldError(null); }}
                      aria-invalid={fieldError === "wallet-required" || undefined}
                      aria-describedby={fieldError === "wallet-required" ? `${title}-wallet-error` : undefined}>
                      <option value="">{t.goalChooseWallet}</option>
                      {choices.map(wallet => <option dir="ltr" className="money" key={wallet.id} value={wallet.id} disabled={wallet.available === "0"}>
                        {wallet.name} · {`\u2066${numberText(wallet.available)} ${activity.currency}\u2069`}
                      </option>)}
                    </Select>
                    {fieldFeedback("wallet")}
                    {selected && <p className="text-muted-foreground">{availableLabel}{" "}
                      <Amount value={selected.available} currency={activity.currency} className="money font-semibold" />
                    </p>}
                  </div>
                  <div className="grid gap-1.5 text-sm">
                    <label htmlFor={`${title}-amount`} className="font-semibold">{amountLabel}</label>
                    <Input id={`${title}-amount`} dir="ltr" className="money rounded-xl" inputMode="decimal" value={amount}
                      onChange={event => { setAmount(event.target.value); setFieldError(null); }}
                      aria-invalid={(fieldError === "amount" || fieldError === limitError) || undefined}
                      aria-describedby={fieldError && fieldError !== "wallet-required" ? `${title}-amount-error` : undefined} />
                    {fieldFeedback("amount")}
                  </div>
                </fieldset>
                {!amountAvailable && <p className="text-sm text-muted-foreground">{t.goalNoCapacity}</p>}
                <Button type="submit" className="justify-self-end" disabled={busy || !amountAvailable}>
                  <SaveIcon size={18} strokeWidth={1.8} aria-hidden />{busy ? t.saving : saveLabel}
                </Button>
              </form>}
          </section>}
          {activity.earmarks.length > 0 && <section className="grid gap-2" aria-labelledby={`${title}-earmarks`}>
            <h3 id={`${title}-earmarks`} className="font-semibold">{t.goalEarmarkedWallets}</h3>
            <dl className="grid gap-2 rounded-2xl border border-border p-3 text-sm">
              {activity.earmarks.map(({ wallet, amount }) => <div key={wallet.id} className="flex flex-wrap justify-between gap-2">
                <dt><bdi className="[overflow-wrap:anywhere]">{wallet.name}</bdi></dt>
                <dd><Amount value={amount} currency={activity.currency} className="money font-semibold" /></dd>
              </div>)}
            </dl>
          </section>}
          <section className="grid gap-2" aria-labelledby={`${title}-history`}>
            <h3 id={`${title}-history`} ref={historyHeading} tabIndex={-1} className="font-semibold">{t.goalActivityHistory}</h3>
            {viewingRelease && correction && <Button variant="outline" className="justify-self-start rounded-full"
              onClick={() => setViewingRelease(null)}>{t.backToDraft}</Button>}
            {activity.activity.length === 0 ? <p className="text-sm text-muted-foreground">{t.goalNoActivity}</p> :
              <ul className="grid divide-y divide-border rounded-2xl border border-border px-3 text-sm">
                {activity.activity.map(entry => <li key={entry.id} id={`${title}-entry-${entry.id}`} tabIndex={-1}
                  className={`grid gap-1 py-3 ${viewingRelease === entry.id ? "bg-gold-soft" : ""}`}>
                  <div className="flex flex-wrap justify-between gap-x-2">
                    <div className="grid min-w-0 gap-0.5">
                      <span className="font-semibold">{entry.kind === "release" ? t.goalReleaseEntry : t.goalContributionEntry}</span>
                      <bdi className="text-muted-foreground [overflow-wrap:anywhere]">{entry.wallet.name}</bdi>
                    </div>
                    <Amount value={entry.amount} currency={entry.currency} className="money font-semibold" />
                  </div>
                  <div className="flex flex-wrap justify-between gap-x-2 text-muted-foreground">
                    <bdi>{parentName(entry.recordedBy, lang)}</bdi>
                    <SavingsActivityDate value={entry.recordedAt} lang={lang} />
                  </div>
                  <SavingsActivityCorrections entry={entry} lang={lang} />
                  {canManage && <div className="flex flex-wrap justify-end gap-1">
                    <Button variant="ghost" className="size-11 p-0" aria-label={t.goalEditActivity} title={t.goalEditActivity}
                      aria-haspopup="dialog" disabled={busy || Boolean(correction)} onClick={() => { setViewingRelease(null); setCorrection(entry); }}>
                      <Pencil size={17} strokeWidth={1.8} aria-hidden />
                    </Button>
                    <DeleteSavingsActivity goalId={goal.id} entry={entry} lang={lang} disabled={busy || Boolean(correction)} onViewRelease={setViewingRelease}
                      onDeleted={() => { invalidateWalletOverview(); historyHeading.current?.focus(); }} onRefresh={invalidateWalletOverview} />
                  </div>}
                </li>)}
              </ul>}
          </section>
        </>}
      </div>
    </dialog>
    {canManage && correction && activity && <CorrectSavingsActivity goalId={goal.id} initialEntry={correction}
      wallets={activity.wallets} lang={lang} visible={!viewingRelease} onViewRelease={setViewingRelease}
      onClose={() => setCorrection(null)} onRefresh={invalidateWalletOverview} />}
    {saveError != null && <ActionErrorDialog lang={lang} title={failedLabel}
      description={saveError === "unavailable" ? uncertainLabel : errorMessage(saveError, lang)}
      pending={busy} onDismiss={() => setSaveError(null)} actions={<>
        <Button variant="outline" disabled={busy} onClick={() => setSaveError(null)}>{t.backToDraft}</Button>
        {(needsReview || saveError === limitError || saveError === "wallet-unavailable" || saveError === "goal-currency-changed" || saveError === conflictError) &&
          <Button disabled={busy} onClick={review}>{t.reviewRecords}</Button>}
      </>}>
        {reviewError != null && <p role="alert" className="text-sm text-destructive">{errorMessage(reviewError, lang)}</p>}
      </ActionErrorDialog>}
  </>;
}
