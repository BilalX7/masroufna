import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { Language } from "../shared/expenses.ts";
import { parseOverallBudgetLimit, type MonthlyBudget } from "../shared/monthly-budgets.ts";
import { overallBudgetProgress } from "../shared/money.ts";
import { api, failureCode } from "./api.ts";
import { ActionErrorDialog, ActionFeedbackDialog, useActionFeedback } from "./components/ActionFeedback.tsx";
import { Amount } from "./components/Amount.tsx";
import { Button, Input } from "./components/ui.tsx";
import { useModalDialog } from "./components/useModalDialog.ts";
import { copy, displayLocale, errorMessage, readableDate } from "./copy.ts";

const budgetCopy = {
  en: {
    set: "Set budget", edit: "Edit budget", label: "Overall Budget Limit", save: "Save budget",
    hint: "Enter a USD amount or leave it blank to remove the limit.",
    invalid: "Enter a positive USD amount with up to two decimal places.",
    remaining: "Remaining", atLimit: "At limit", over: "Over budget", progress: "Overall budget used",
    loading: "Loading budget…", loadFailed: "The budget could not be loaded.",
    saved: "Budget saved", cleared: "Overall limit cleared", saveFailed: "Budget could not be saved",
    ownerOnly: "Only the Workspace Owner can save this budget.",
    discard: "Discard changes?", discardDetail: "Your unsaved budget changes will be lost.", discardAction: "Discard changes",
    review: "Review saved budget", reviewed: "Latest saved limit", noLimit: "No limit",
    conflict: "The budget changed while you were editing. Review the latest limit before saving your draft.",
    uncertain: "The save could not be confirmed. Review the latest limit before saving again.",
  },
  ar: {
    set: "تحديد الميزانية", edit: "تعديل الميزانية", label: "حدّ الميزانية الإجمالي", save: "حفظ الميزانية",
    hint: "أدخل مبلغاً بالدولار الأميركي أو اترك الحقل فارغاً لإزالة الحدّ.",
    invalid: "أدخل مبلغاً موجباً بالدولار الأميركي بمنزلتين عشريتين كحدّ أقصى.",
    remaining: "المتبقّي", atLimit: "بلغت حدّ الميزانية", over: "تجاوز الميزانية", progress: "المستخدم من الميزانية الإجمالية",
    loading: "جارٍ تحميل الميزانية…", loadFailed: "تعذّر تحميل الميزانية.",
    saved: "تمّ حفظ الميزانية", cleared: "تمّت إزالة الحدّ الإجمالي", saveFailed: "تعذّر حفظ الميزانية",
    ownerOnly: "مالك مساحة العمل وحده يمكنه حفظ هذه الميزانية.",
    discard: "تجاهل التعديلات؟", discardDetail: "ستفقد تعديلات الميزانية غير المحفوظة.", discardAction: "تجاهل التعديلات",
    review: "راجع الميزانية المحفوظة", reviewed: "آخر حدّ محفوظ", noLimit: "بلا حدّ",
    conflict: "تغيّرت الميزانية أثناء التعديل. راجع آخر حدّ محفوظ قبل حفظ المسودة.",
    uncertain: "تعذّر تأكيد الحفظ. راجع آخر حدّ محفوظ قبل إعادة الحفظ.",
  },
};

function BudgetAmount({ value, lang }: { value: string; lang: Language }) {
  return <Amount value={value} currency="USD" localizedCurrency={lang} minimumFractionDigits={2}
    className="money whitespace-normal [overflow-wrap:anywhere]" />;
}

export function OverallBudget({ lang, month, isOwner, spent }: {
  lang: Language; month: string; isOwner: boolean; spent: string;
}) {
  const t = budgetCopy[lang];
  const [budget, setBudget] = useState<MonthlyBudget | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    const request = new AbortController();
    api.monthlyBudget(month, request.signal).then(
      result => { if (!request.signal.aborted) setBudget(result); },
      () => { if (!request.signal.aborted) setLoadFailed(true); },
    );
    return () => request.abort();
  }, [month, attempt]);

  if (loadFailed) return <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-coral-soft p-2 text-sm text-foreground">
    <span role="alert">{t.loadFailed}</span>
    <Button variant="outline" className="rounded-full" onClick={() => { setLoadFailed(false); setAttempt(previous => previous + 1); }}>{copy[lang].retry}</Button>
  </div>;
  if (!budget) return <p role="status" className="text-sm">{t.loading}</p>;

  const limit = budget.overallLimit;
  const progress = limit === null ? null : overallBudgetProgress(spent, limit);
  return <>
    {progress && limit !== null && <div className="mt-3 grid min-w-0 gap-2 text-sm">
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="min-w-0">{t.label} <BudgetAmount value={limit} lang={lang} /></span>
        <bdi dir="ltr" className="money font-semibold">{new Intl.NumberFormat(displayLocale(lang), { style: "percent", maximumFractionDigits: 2 }).format(progress.percent / 100)}</bdi>
      </div>
      <div role="progressbar" aria-label={t.progress} aria-valuenow={progress.percent} className="h-2.5 overflow-hidden rounded-full bg-primary-foreground/20">
        <div className="h-full rounded-full bg-[var(--brand-gold)]" style={{ inlineSize: `${progress.percent}%` }} />
      </div>
      <p className={progress.status === "over" ? "w-fit max-w-full rounded-xl bg-coral-soft px-3 py-1 font-semibold text-destructive" : "font-semibold"}>
        {t[progress.status]} {progress.status !== "atLimit" && <BudgetAmount value={progress.difference} lang={lang} />}
      </p>
    </div>}
    {isOwner && <Button variant="outline" className="mt-2 rounded-full bg-card text-foreground" aria-haspopup="dialog" onClick={() => setEditing(true)}>
      {limit === null ? t.set : t.edit}
    </Button>}
    {editing && <BudgetEditor lang={lang} month={month} canSave={isOwner} initialBudget={budget} onUpdate={setBudget} onClose={() => setEditing(false)} />}
  </>;
}

function BudgetEditor({ lang, month, canSave, initialBudget, onUpdate, onClose }: {
  lang: Language; month: string; canSave: boolean; initialBudget: MonthlyBudget; onUpdate: (budget: MonthlyBudget) => void; onClose: () => void;
}) {
  const t = budgetCopy[lang];
  const common = copy[lang];
  const { showSuccess } = useActionFeedback();
  const id = useId();
  const [baseline, setBaseline] = useState(initialBudget);
  const [draft, setDraft] = useState(initialBudget.overallLimit ?? "");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [invalid, setInvalid] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [failure, setFailure] = useState<{ code: unknown; reviewFailed?: boolean } | null>(null);
  const [needsReview, setNeedsReview] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const dialog = useModalDialog(requestClose);
  const monthLabel = <time dateTime={month} dir="ltr" className="money"><bdi>{readableDate(month, lang, true)}</bdi></time>;
  const amount = parseOverallBudgetLimit(draft);
  const dirty = amount !== baseline.overallLimit;

  function close() {
    dialog.ref.current?.close();
    onClose();
  }

  function requestClose() {
    if (submitting.current) return;
    if (dirty) setDiscard(true);
    else close();
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave || submitting.current || needsReview || !dirty) return;
    if (amount === undefined) { setInvalid(true); return; }
    submitting.current = true;
    setBusy(true);
    try {
      const saved = await api.saveMonthlyBudget(month, draft, baseline.revision);
      onUpdate(saved);
      close();
      showSuccess({ title: saved.overallLimit === null ? t.cleared : t.saved, detail: monthLabel });
    } catch (error) {
      const code = failureCode(error);
      if (code === "amount") setInvalid(true);
      else {
        setNeedsReview(code === "conflict" || code === "unavailable");
        setFailure({ code });
      }
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  async function review() {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    try {
      const latest = await api.monthlyBudget(month);
      setBaseline(latest);
      onUpdate(latest);
      setNeedsReview(false);
      setReviewed(true);
      setFailure(null);
    } catch (error) {
      setFailure({ code: failureCode(error), reviewFailed: true });
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return <dialog {...dialog} className="expense-dialog text-foreground" aria-labelledby={`${id}-title`}>
    <form className="expense-dialog-body grid gap-4" noValidate onSubmit={save}>
      <div>
        <h2 id={`${id}-title`} className="text-xl font-semibold">{initialBudget.overallLimit === null ? t.set : t.edit}</h2>
        <p className="text-sm text-muted-foreground">{monthLabel}</p>
      </div>
      {reviewed && <p className="rounded-xl bg-gold-soft p-3 text-sm" role="status">{t.reviewed} · {baseline.overallLimit === null ? t.noLimit : <BudgetAmount value={baseline.overallLimit} lang={lang} />}</p>}
      <label className="grid min-w-0 gap-1.5 text-sm font-semibold">
        {t.label}
        <Input autoFocus dir="ltr" className="money rounded-xl font-normal" inputMode="decimal" autoComplete="off" maxLength={64}
          value={draft} disabled={busy} readOnly={!canSave} aria-describedby={`${id}-hint${invalid ? ` ${id}-error` : ""}`} aria-invalid={invalid}
          onChange={event => { setDraft(event.target.value); setInvalid(false); }} />
      </label>
      <p id={`${id}-hint`} className="text-sm text-muted-foreground">{canSave ? t.hint : t.ownerOnly}</p>
      {invalid && <p id={`${id}-error`} role="alert" className="text-sm text-destructive">{t.invalid}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" className="rounded-full" onClick={requestClose} disabled={busy}>{common.cancel}</Button>
        {canSave && (needsReview ? <Button type="button" onClick={review} disabled={busy}>{t.review}</Button>
          : <Button type="submit" disabled={busy || !dirty}>{busy ? common.saving : t.save}</Button>)}
      </div>
    </form>
    {discard && <ActionFeedbackDialog lang={lang} title={t.discard} description={t.discardDetail} warning onDismiss={() => setDiscard(false)}
      actions={<><Button variant="outline" onClick={() => setDiscard(false)}>{common.backToDraft}</Button>
        <Button variant="destructive" onClick={close}>{t.discardAction}</Button></>} />}
    {failure && <ActionErrorDialog lang={lang} title={failure.reviewFailed ? t.loadFailed : t.saveFailed}
      description={failure.reviewFailed ? errorMessage(failure.code, lang) : failure.code === "conflict" ? t.conflict : needsReview ? t.uncertain : errorMessage(failure.code, lang)}
      pending={busy} onDismiss={() => setFailure(null)} actions={<>
        <Button variant="outline" onClick={() => setFailure(null)} disabled={busy}>{common.backToDraft}</Button>
        {canSave && needsReview && <Button onClick={review} disabled={busy}>{t.review}</Button>}
      </>} />}
  </dialog>;
}
