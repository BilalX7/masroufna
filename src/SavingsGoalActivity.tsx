import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Plus, X } from "lucide-react";
import type { Language } from "../shared/expenses.ts";
import { compareAmounts } from "../shared/money.ts";
import { validateSavingsContribution, type SavingsContribution, type SavingsContributionReview, type SavingsGoal } from "../shared/savings-goals.ts";
import { api, failureCode } from "./api.ts";
import { copy, errorMessage, numberText, parentName, readableDateTime } from "./copy.ts";
import { ActionErrorDialog } from "./components/ActionFeedback.tsx";
import { Amount } from "./components/Amount.tsx";
import { useModalDialog } from "./components/useModalDialog.ts";
import { Button, Input, Select } from "./components/ui.tsx";

export function SavingsGoalActivity({ scope, goal, lang, canManage, onClose, onSaved }: {
  scope: string; goal: SavingsGoal; lang: Language; canManage: boolean;
  onClose: () => void; onSaved: (entry: SavingsContribution) => void;
}) {
  const t = copy[lang];
  const title = useId();
  const storageKey = `masroufna-pending-contribution:${scope}:${goal.id}`;
  const [pendingSubmission] = useState(() => canManage ? sessionStorage.getItem(storageKey) : null);
  const [activity, setActivity] = useState<SavingsContributionReview | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const [walletId, setWalletId] = useState("");
  const [amount, setAmount] = useState("");
  const [fieldError, setFieldError] = useState<"wallet-required" | "amount" | "contribution-capacity" | null>(null);
  const [saveError, setSaveError] = useState<unknown>(pendingSubmission ? "unavailable" : null);
  const [reviewError, setReviewError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [needsReview, setNeedsReview] = useState(Boolean(pendingSubmission));
  const [submissionId] = useState(() => pendingSubmission ?? crypto.randomUUID());
  const wasUncertain = useRef(Boolean(pendingSubmission));
  const pending = useRef(false);
  const dialog = useModalDialog(close);

  useEffect(() => {
    const controller = new AbortController();
    api.savingsContributions(goal.id, controller.signal).then(latest => {
      if (controller.signal.aborted) return;
      setActivity(latest);
    }, failure => {
      if (!controller.signal.aborted) setLoadError(failureCode(failure));
    });
    return () => controller.abort();
  }, [goal.id, attempt]);

  const selected = activity?.wallets.find(wallet => wallet.id === walletId);
  const fundingAvailable = activity?.wallets.some(wallet => wallet.available !== "0");

  function close() {
    if (!pending.current) onClose();
  }

  function saved(entry: SavingsContribution) {
    sessionStorage.removeItem(storageKey);
    onSaved(entry);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    if (needsReview) { setSaveError("unavailable"); return; }
    if (!activity) return;
    const validated = validateSavingsContribution({ amount, walletId, currency: activity.currency });
    if (validated.error !== undefined) {
      if (validated.error === "currency") setSaveError(validated.error);
      else setFieldError(validated.error);
      return;
    }
    if (!selected || selected.available === "0") { setFieldError("wallet-required"); return; }
    if (compareAmounts(validated.value.amount, selected.available) > 0) { setFieldError("contribution-capacity"); return; }
    setFieldError(null);
    pending.current = true;
    setBusy(true);
    try {
      sessionStorage.setItem(storageKey, submissionId);
      saved(await api.recordSavingsContribution(goal.id, validated.value, submissionId));
    } catch (failure) {
      const code = failureCode(failure);
      if (code === "unavailable") wasUncertain.current = true;
      else if (!wasUncertain.current) sessionStorage.removeItem(storageKey);
      setNeedsReview(code === "unavailable" || code === "contribution-submission-used");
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
        const { contribution } = await api.reviewSavingsContribution(goal.id, submissionId);
        if (contribution) { saved(contribution); return; }
      }
      const latest = await api.savingsContributions(goal.id);
      if (latest.currency !== activity?.currency) setWalletId("");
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
          {canManage && <section className="grid gap-3 rounded-2xl bg-muted p-4" aria-labelledby={`${title}-contribute`}>
            <h3 id={`${title}-contribute`} className="font-semibold">{t.goalContribute}</h3>
            {activity.wallets.length === 0 ? <p className="text-sm text-muted-foreground">{t.goalFunding}</p> :
              <form onSubmit={submit} noValidate className="grid gap-3">
                <fieldset className="grid min-w-0 gap-3" disabled={busy || !fundingAvailable}>
                  <div className="grid gap-1.5 text-sm">
                    <label htmlFor={`${title}-wallet`} className="font-semibold">{t.wallet}</label>
                    <Select id={`${title}-wallet`} className="rounded-xl" value={walletId}
                      onChange={event => { setWalletId(event.target.value); setFieldError(null); }}
                      aria-invalid={fieldError === "wallet-required" || undefined}
                      aria-describedby={fieldError === "wallet-required" ? `${title}-wallet-error` : undefined}>
                      <option value="">{t.goalChooseWallet}</option>
                      {activity.wallets.map(wallet => <option dir="ltr" className="money" key={wallet.id} value={wallet.id} disabled={wallet.available === "0"}>
                        {wallet.name} · {`\u2066${numberText(wallet.available)} ${activity.currency}\u2069`}
                      </option>)}
                    </Select>
                    {fieldFeedback("wallet")}
                    {selected && <p className="text-muted-foreground">{t.goalCanContribute}{" "}
                      <Amount value={selected.available} currency={activity.currency} className="money font-semibold" />
                    </p>}
                  </div>
                  <div className="grid gap-1.5 text-sm">
                    <label htmlFor={`${title}-amount`} className="font-semibold">{t.goalContributionAmount}</label>
                    <Input id={`${title}-amount`} dir="ltr" className="money rounded-xl" inputMode="decimal" value={amount}
                      onChange={event => { setAmount(event.target.value); setFieldError(null); }}
                      aria-invalid={(fieldError === "amount" || fieldError === "contribution-capacity") || undefined}
                      aria-describedby={fieldError && fieldError !== "wallet-required" ? `${title}-amount-error` : undefined} />
                    {fieldFeedback("amount")}
                  </div>
                </fieldset>
                {!fundingAvailable && <p className="text-sm text-muted-foreground">{t.goalNoCapacity}</p>}
                <Button type="submit" className="justify-self-end" disabled={busy || !fundingAvailable}>
                  <Plus size={18} strokeWidth={1.8} aria-hidden />{busy ? t.saving : t.goalSaveContribution}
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
            <h3 id={`${title}-history`} className="font-semibold">{t.goalContributionHistory}</h3>
            {activity.contributions.length === 0 ? <p className="text-sm text-muted-foreground">{t.goalNoContributions}</p> :
              <ul className="grid divide-y divide-border rounded-2xl border border-border px-3 text-sm">
                {activity.contributions.map(entry => <li key={entry.id} className="grid gap-1 py-3">
                  <div className="flex flex-wrap justify-between gap-x-2">
                    <bdi className="font-semibold [overflow-wrap:anywhere]">{entry.wallet.name}</bdi>
                    <Amount value={entry.amount} currency={entry.currency} className="money font-semibold" />
                  </div>
                  <div className="flex flex-wrap justify-between gap-x-2 text-muted-foreground">
                    <bdi>{parentName(entry.recordedBy, lang)}</bdi>
                    <time dir="ltr" className="money" dateTime={entry.recordedAt}>
                      <bdi dir={lang === "ar" ? "rtl" : "ltr"}>{readableDateTime(entry.recordedAt, lang)}</bdi>
                    </time>
                  </div>
                </li>)}
              </ul>}
          </section>
        </>}
      </div>
    </dialog>
    {saveError != null && <ActionErrorDialog lang={lang} title={t.goalContributionFailed}
      description={saveError === "unavailable" ? t.goalContributionUncertain : errorMessage(saveError, lang)}
      pending={busy} onDismiss={() => setSaveError(null)} actions={<>
        <Button variant="outline" disabled={busy} onClick={() => setSaveError(null)}>{t.backToDraft}</Button>
        {(needsReview || saveError === "contribution-capacity" || saveError === "wallet-unavailable" || saveError === "goal-currency-changed" || saveError === "contribution-conflict") &&
          <Button disabled={busy} onClick={review}>{t.reviewRecords}</Button>}
      </>}>
        {reviewError != null && <p role="alert" className="text-sm text-destructive">{errorMessage(reviewError, lang)}</p>}
      </ActionErrorDialog>}
  </>;
}
