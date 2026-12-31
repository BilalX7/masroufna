import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Goal, History, Pencil, Plus, Wallet, X } from "lucide-react";
import { goalFieldsByError, maxGoalNameLength, validateSavingsGoal, type SavingsGoal, type SavingsGoalInput, type SavingsGoals } from "../../../shared/savings-goals.ts";
import type { Language } from "../../../shared/expenses.ts";
import { budgetProgress, compareAmounts } from "../../../shared/money.ts";
import { api, failureCode } from "../../lib/api.ts";
import { copy, errorMessage, readableDate } from "../../i18n/copy.ts";
import { ActionErrorDialog, useActionFeedback } from "../../components/ActionFeedback.tsx";
import { Amount } from "../../components/Amount.tsx";
import { CurrencyPills } from "../../components/ChoicePills.tsx";
import { useModalDialog } from "../../components/useModalDialog.ts";
import { Button, Input } from "../../components/ui.tsx";
import { subscribeToSavingsRefresh } from "./savings-refresh.ts";
import { SavingsShortfalls } from "./SavingsShortfalls.tsx";
import { SavingsGoalActivity } from "./SavingsGoalActivity.tsx";

export function SavingsGoalsScreen({ scope, lang, canManage, isOwner, activityId, onOpenActivity, onCloseActivity, onOpenWallets }: {
  scope: string; lang: Language; canManage: boolean; isOwner: boolean;
  activityId?: string; onOpenActivity: (id: string) => void; onCloseActivity: () => void; onOpenWallets: () => void;
}) {
  const t = copy[lang];
  const [overview, setOverview] = useState<SavingsGoals | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState<{ goal?: SavingsGoal } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const { showSuccess } = useActionFeedback();

  useEffect(() => {
    const controller = new AbortController();
    api.savingsGoals(controller.signal).then(data => {
      if (!controller.signal.aborted) {
        setOverview(data);
        setError(null);
      }
    }, failure => {
      if (!controller.signal.aborted) setError(failureCode(failure));
    });
    const unsubscribe = subscribeToSavingsRefresh(() => {
      controller.abort();
      setAttempt(previous => previous + 1);
    });
    return () => {
      controller.abort();
      unsubscribe();
    };
  }, [attempt]);

  function reload() {
    setError(null);
    setOverview(null);
    setAttempt(previous => previous + 1);
  }

  function saved(goal: SavingsGoal) {
    setOverview(current => current && {
      ...current,
      goals: current.goals.some(entry => entry.id === goal.id)
        ? current.goals.map(entry => entry.id === goal.id ? { ...goal, shortfalls: entry.shortfalls } : entry) : [goal, ...current.goals],
    });
    setDraft(null);
    if (draft?.goal) setAttempt(previous => previous + 1);
    showSuccess({ title: draft?.goal ? t.goalUpdated : t.goalCreated, detail: <bdi>{goal.name}</bdi> });
    if (!draft?.goal) requestAnimationFrame(() => heading.current?.focus());
  }

  const activityGoal = overview?.goals.find(goal => goal.id === activityId);
  const addGoal = () => setDraft({});
  const showFunding = overview && (overview.goals.length === 0 ? overview.fundingCurrencies.length < 2 :
    overview.goals.some(goal => !overview.fundingCurrencies.includes(goal.currency)));
  const addButton = <Button className="rounded-full" onClick={addGoal} aria-haspopup="dialog"><Plus size={18} strokeWidth={1.8} aria-hidden />{t.newGoal}</Button>;

  return <section aria-labelledby="goals-title">
    <header className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 id="goals-title" ref={heading} tabIndex={-1} className="text-3xl font-bold sm:text-4xl">{t.goals}</h1>
        <p className="mt-1.5 text-muted-foreground">{t.goalsSubtitle}</p>
      </div>
      {canManage && overview && overview.goals.length > 0 && <div>{addButton}</div>}
    </header>
    {error != null && <div role="alert" className="history-card grid justify-items-start gap-3 bg-coral-soft! p-5 text-destructive">
      <p>{errorMessage(error, lang)}</p>
      <Button variant="outline" className="rounded-full" onClick={reload}>{t.retry}</Button>
    </div>}
    {error == null && !overview && <p role="status">{t.loading}</p>}
    {overview?.goals.length === 0 && <div className="history-card flex flex-col items-center px-6 py-14 text-center">
      <div className="relative mb-5">
        <div className="absolute -inset-3 rounded-full bg-gold-soft blur-xl" />
        <span className="relative grid size-20 place-items-center rounded-[1.75rem] bg-[var(--primary-soft)] text-primary">
          <Goal size={40} strokeWidth={1.8} aria-hidden />
        </span>
      </div>
      <h2 className="text-lg font-semibold">{t.noGoals}</h2>
      {canManage && <div className="mt-6">{addButton}</div>}
    </div>}
    {!!overview?.goals.length && <ul className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {overview.goals.map(goal => <li key={goal.id}><GoalCard goal={goal} lang={lang}
        onEdit={canManage ? () => setDraft({ goal }) : undefined} onActivity={() => onOpenActivity(goal.id)} /></li>)}
    </ul>}
    {showFunding && <aside className="history-card mt-4 flex flex-wrap items-center justify-between gap-3 p-5">
      <p className="text-sm text-muted-foreground">{t.goalFunding}</p>
      {isOwner && <Button variant="outline" className="rounded-full" onClick={onOpenWallets}>
        <Wallet size={18} strokeWidth={1.8} aria-hidden />{overview.trackingActive ? t.manageGoalWallets : t.setUpWallets}
      </Button>}
    </aside>}
    {activityId && overview && !activityGoal && <div className="page-card grid justify-items-start gap-2 p-4">
      <p role="alert">{errorMessage("not-found", lang)}</p>
      <Button variant="outline" onClick={onCloseActivity}>{t.back}</Button>
    </div>}
    {activityGoal && <SavingsGoalActivity key={activityGoal.id} scope={scope} goal={activityGoal} lang={lang} canManage={canManage}
      onClose={onCloseActivity}
      onSaved={entry => {
        onCloseActivity();
        reload();
        requestAnimationFrame(() => heading.current?.focus());
        showSuccess({ title: entry.kind === "release" ? t.goalReleaseSaved : t.goalContributionSaved, detail: <>
          <bdi>{activityGoal.name}</bdi> · <Amount value={entry.amount} currency={entry.currency} className="money" />
        </> });
      }} />}
    {canManage && draft && <GoalForm lang={lang} goal={draft.goal} onClose={() => setDraft(null)}
      onSaved={saved} onReview={async () => {
        const latest = await api.savingsGoals();
        setOverview(latest);
        return latest.goals;
      }} />}
  </section>;
}

function GoalCard({ goal, lang, onEdit, onActivity }: {
  goal: SavingsGoal; lang: Language; onEdit?: () => void; onActivity?: () => void;
}) {
  const t = copy[lang];
  return <article className="history-card grid gap-4 p-5 sm:p-6">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <h2 dir="auto" className="min-w-0 text-lg font-semibold [overflow-wrap:anywhere]">{goal.name}</h2>
      {compareAmounts(goal.savedAmount, goal.targetAmount) >= 0 &&
        <span className="rounded-full bg-sage-soft px-2.5 py-1 text-xs font-semibold text-primary">{t.goalReached}</span>}
      {onEdit && <Button variant="outline" className="rounded-full text-sm" aria-haspopup="dialog"
        aria-label={t.editNamedGoal.replace("{name}", goal.name)} onClick={onEdit}><Pencil size={16} strokeWidth={1.8} aria-hidden />{t.editGoal}</Button>}
    </div>
    <dl className="grid gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2"><dt className="text-sm text-muted-foreground">{t.goalSaved}</dt>
        <dd><Amount value={goal.savedAmount} currency={goal.currency} className="money font-semibold" /></dd></div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-2"><dt className="text-sm text-muted-foreground">{t.goalTarget}</dt>
        <dd><Amount value={goal.targetAmount} currency={goal.currency} className="money font-semibold" /></dd></div>
      {goal.deadline && <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <dt className="text-sm text-muted-foreground">{t.goalDeadline}</dt>
        <dd><time dir="ltr" className="money" dateTime={goal.deadline}>
          <bdi dir={lang === "ar" ? "rtl" : "ltr"}>{readableDate(goal.deadline, lang)}</bdi>
        </time></dd>
      </div>}
    </dl>
    <progress className="goal-progress h-2 w-full overflow-hidden rounded-full" aria-label={t.goalProgress}
      max={100} value={budgetProgress(goal.savedAmount, goal.targetAmount).percent} />
    <SavingsShortfalls shortfalls={goal.shortfalls} lang={lang} />
    {onActivity && <Button variant="outline" className="justify-self-start rounded-full text-sm" aria-haspopup="dialog"
      aria-label={t.goalNamedActivity.replace("{name}", goal.name)} onClick={onActivity}>
      <History size={16} strokeWidth={1.8} aria-hidden />{t.goalActivity}
    </Button>}
  </article>;
}

type GoalField = keyof SavingsGoalInput;

function GoalForm({ lang, goal, onClose, onSaved, onReview }: {
  lang: Language; goal?: SavingsGoal; onClose: () => void; onSaved: (goal: SavingsGoal) => void; onReview: () => Promise<SavingsGoal[]>;
}) {
  const t = copy[lang];
  const id = useId();
  const [draft, setDraft] = useState<SavingsGoalInput>(() => ({
    name: goal?.name ?? "", targetAmount: goal?.targetAmount ?? "", currency: goal?.currency ?? "USD", deadline: goal?.deadline ?? "",
  }));
  const [fieldError, setFieldError] = useState<{ field: GoalField; code: unknown } | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  const [needsReview, setNeedsReview] = useState(false);
  const [checking, setChecking] = useState(false);
  const [reviewFailed, setReviewFailed] = useState(false);
  const [reviewed, setReviewed] = useState<SavingsGoal[] | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [submissionId] = useState(() => crypto.randomUUID());
  const dialog = useModalDialog(close);
  const name = useRef<HTMLInputElement>(null);
  const amount = useRef<HTMLInputElement>(null);
  const deadline = useRef<HTMLInputElement>(null);

  function close() {
    if (!inFlight.current) onClose();
  }

  function change<Field extends GoalField>(field: Field, value: SavingsGoalInput[Field]) {
    setDraft(current => ({ ...current, [field]: value }));
    if (fieldError?.field === field) setFieldError(null);
  }

  function invalid(field: GoalField, code: unknown) {
    setFieldError({ field, code });
    const control = field === "name" ? name.current : field === "targetAmount" ? amount.current :
      field === "deadline" ? deadline.current : dialog.ref.current?.querySelector<HTMLInputElement>("input[name=currency]:checked");
    requestAnimationFrame(() => control?.focus());
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    if (needsReview) { setFailure("unavailable"); return; }
    if (deadline.current?.validity.badInput) { invalid("deadline", "goal-deadline"); return; }
    setReviewed(null);
    setReviewFailed(false);
    const result = validateSavingsGoal({ ...draft, deadline: draft.deadline || null });
    if (result.error !== undefined) { invalid(goalFieldsByError[result.error], result.error); return; }
    setFieldError(null);
    inFlight.current = true;
    setBusy(true);
    try {
      const saved = goal ? await api.editSavingsGoal(goal.id, { ...result.value, revision: goal.revision }) :
        await api.createSavingsGoal(result.value, submissionId);
      onSaved(saved);
    } catch (error) {
      const code = failureCode(error);
      if (typeof code === "string" && Object.hasOwn(goalFieldsByError, code)) {
        invalid(goalFieldsByError[code as keyof typeof goalFieldsByError], code);
      } else {
        setNeedsReview(code === "unavailable");
        setFailure(code);
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function reviewLatest() {
    setChecking(true);
    setReviewFailed(false);
    try {
      const latest = await onReview();
      setReviewed(latest.filter(entry => goal ? entry.id === goal.id : entry.name === draft.name.trim()));
      if (!goal || latest.some(entry => entry.id === goal.id && entry.revision === goal.revision)) setNeedsReview(false);
    } catch {
      setReviewFailed(true);
    } finally {
      setChecking(false);
    }
  }

  const fieldMessage = (field: GoalField) => fieldError?.field === field && <p id={`${id}-${field}-error`} role="alert" className="text-sm text-destructive">
    {errorMessage(fieldError.code, lang)}
  </p>;
  const errorProps = (field: GoalField) => fieldError?.field === field
    ? { "aria-invalid": true, "aria-describedby": `${id}-${field}-error` } : {};

  return <>
    <dialog {...dialog} className="expense-dialog" aria-labelledby={`${id}-title`}>
      <form onSubmit={submit} noValidate className="expense-dialog-body grid gap-4">
        <div className="flex items-center justify-between gap-2">
          <h2 id={`${id}-title`} className="text-xl font-bold">{goal ? t.editGoal : t.newGoal}</h2>
          <Button variant="ghost" className="rounded-full p-2" aria-label={t.close} disabled={busy} onClick={close}><X size={20} strokeWidth={1.8} aria-hidden /></Button>
        </div>
        <fieldset className="grid min-w-0 gap-4" disabled={busy}>
          <label className="grid gap-1.5 text-sm font-semibold">
            {t.goalName}<Input ref={name} autoFocus dir="auto" value={draft.name} maxLength={maxGoalNameLength}
              className="rounded-xl" onChange={event => change("name", event.target.value)} {...errorProps("name")} />
            {fieldMessage("name")}
          </label>
          <fieldset className="min-w-0" disabled={goal?.currencyLocked}>
            <CurrencyPills lang={lang} value={draft.currency} onChange={value => change("currency", value)} invalid={fieldError?.field === "currency"} />
            {fieldMessage("currency")}
            {goal?.currencyLocked && <p className="mt-1.5 text-sm text-muted-foreground">{errorMessage("goal-currency-locked", lang)}</p>}
          </fieldset>
          <label className="grid gap-1.5 text-sm font-semibold">
            {t.goalTarget}<Input ref={amount} dir="ltr" inputMode="decimal" value={draft.targetAmount}
              className="money rounded-xl" onChange={event => change("targetAmount", event.target.value)} {...errorProps("targetAmount")} />
            {fieldMessage("targetAmount")}
          </label>
          <label className="grid gap-1.5 text-sm font-semibold">
            {t.goalOptionalDeadline}<Input ref={deadline} dir="ltr" type="date" value={draft.deadline ?? ""}
              className="money rounded-xl" onChange={event => change("deadline", event.target.value)} {...errorProps("deadline")} />
            {fieldMessage("deadline")}
          </label>
        </fieldset>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" className="rounded-full" onClick={close} disabled={busy}>{t.cancel}</Button>
          <Button type="submit" disabled={busy}>{busy ? t.saving : t.saveGoal}</Button>
        </div>
      </form>
    </dialog>
    {failure != null && <ActionErrorDialog lang={lang} title={t.goalSaveFailed}
      description={failure === "unavailable" ? t.goalSaveUncertain : failure === "conflict" ? t.currentRecordChanged : errorMessage(failure, lang)}
      pending={checking} onDismiss={() => setFailure(null)} actions={<>
        <Button variant="outline" disabled={checking} onClick={() => setFailure(null)}>{t.backToDraft}</Button>
        {(failure === "unavailable" || failure === "conflict") && !reviewed &&
          <Button disabled={checking} onClick={reviewLatest}>{checking ? t.loading : t.reviewRecords}</Button>}
      </>}>
        {reviewFailed && <p role="alert" className="text-sm text-destructive">{t.goalReviewFailed}</p>}
        {reviewed && <div className="grid max-h-56 gap-2 overflow-y-auto text-start">
          <p className="text-sm font-semibold">{reviewed.length ? t.reviewedGoals : t.noMatchingGoals}</p>
          {reviewed.map(entry => <GoalCard key={entry.id} goal={entry} lang={lang} />)}
        </div>}
      </ActionErrorDialog>}
  </>;
}
