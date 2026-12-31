import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent } from "react";
import type { CatalogCategory } from "../../../shared/categories.ts";
import type { Language } from "../../../shared/expenses.ts";
import { hasBudgetLimits, parseBudgetLimit, type MonthlyBudget } from "../../../shared/monthly-budgets.ts";
import { budgetProgress } from "../../../shared/money.ts";
import { api, ApiError, failureCode } from "../../lib/api.ts";
import { ActionErrorDialog, ActionFeedbackDialog, useActionFeedback } from "../../components/ActionFeedback.tsx";
import { Amount } from "../../components/Amount.tsx";
import { AnimatedUsdAmount } from "../../components/AnimatedUsdAmount.tsx";
import { CategoryLabel, categoryName, useCategoryResolver } from "../categories/CategoryMark.tsx";
import { Button, Input } from "../../components/ui.tsx";
import { useModalDialog } from "../../components/useModalDialog.ts";
import { copy, displayLocale, errorMessage, readableDate } from "../../i18n/copy.ts";
import { useWorkspaceCategories } from "../categories/WorkspaceCategories.tsx";
import { PreviousBudgetCopy, previousBudgetCopy, usePreviousBudgetCopy } from "./PreviousBudgetCopy.tsx";

const budgetCopy = {
  en: {
    set: "Set budget", edit: "Edit budget", label: "Overall Budget Limit", save: "Save budget",
    categoryLimits: "Category Budget Limits", categoryLimit: "Category limit", removeLimit: "Remove limit", keepLimit: "Keep saved limit",
    categoryProgress: "Budget used for", categoryUnavailable: "Check this Category or remove its draft limit.",
    categoryFieldsUnavailable: "Some Categories are unavailable. Check the marked fields.",
    hint: "Enter USD amounts. Leave a field blank to remove its limit.",
    invalid: "Enter a positive USD amount with up to two decimal places.",
    remaining: "Remaining", atLimit: "At limit", over: "Over budget", progress: "Overall budget used",
    loading: "Loading budget…", loadFailed: "The budget could not be loaded.",
    saved: "Budget saved", cleared: "Budget limits cleared", saveFailed: "Budget could not be saved",
    ownerOnly: "Only the Workspace Owner can save this budget.",
    discard: "Discard changes?", discardDetail: "Your unsaved budget changes will be lost.", discardAction: "Discard changes",
    review: "Review saved budget", reviewed: "Latest saved limits", noLimit: "No limit",
    conflict: "The budget changed while you were editing. Review the latest limits before saving your draft.",
    uncertain: "The save could not be confirmed. Review the latest limits before saving again.",
  },
  ar: {
    set: "تحديد الميزانية", edit: "تعديل الميزانية", label: "حدّ الميزانية الإجمالي", save: "حفظ الميزانية",
    categoryLimits: "حدود ميزانية الفئات", categoryLimit: "حدّ الفئة", removeLimit: "إزالة الحدّ", keepLimit: "الإبقاء على الحدّ المحفوظ",
    categoryProgress: "المستخدم من ميزانية", categoryUnavailable: "راجع هيدي الفئة أو أزل حدّها من المسودة.",
    categoryFieldsUnavailable: "بعض الفئات مش متاحة. راجع الحقول المحدّدة.",
    hint: "أدخل المبالغ بالدولار الأميركي. اترك الحقل فارغاً لإزالة الحدّ.",
    invalid: "أدخل مبلغاً موجباً بالدولار الأميركي بمنزلتين عشريتين كحدّ أقصى.",
    remaining: "المتبقّي", atLimit: "بلغت حدّ الميزانية", over: "تجاوز الميزانية", progress: "المستخدم من الميزانية الإجمالية",
    loading: "جارٍ تحميل الميزانية…", loadFailed: "تعذّر تحميل الميزانية.",
    saved: "تمّ حفظ الميزانية", cleared: "تمّت إزالة حدود الميزانية", saveFailed: "تعذّر حفظ الميزانية",
    ownerOnly: "مالك مساحة العمل وحده يمكنه حفظ هذه الميزانية.",
    discard: "تجاهل التعديلات؟", discardDetail: "ستفقد تعديلات الميزانية غير المحفوظة.", discardAction: "تجاهل التعديلات",
    review: "راجع الميزانية المحفوظة", reviewed: "آخر حدود محفوظة", noLimit: "بلا حدّ",
    conflict: "تغيّرت الميزانية أثناء التعديل. راجع آخر حدود محفوظة قبل حفظ المسودة.",
    uncertain: "تعذّر تأكيد الحفظ. راجع آخر حدود محفوظة قبل إعادة الحفظ.",
  },
};

function BudgetAmount({ value, lang }: { value: string; lang: Language }) {
  return <Amount value={value} currency="USD" localizedCurrency={lang} minimumFractionDigits={2}
    className="money whitespace-normal [overflow-wrap:anywhere]" />;
}

export function useMonthlyBudget(month: string) {
  const [result, setResult] = useState<{ month: string; budget: MonthlyBudget | null } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const request = new AbortController();
    api.monthlyBudget(month, request.signal).then(
      budget => { if (!request.signal.aborted) setResult({ month, budget }); },
      () => { if (!request.signal.aborted) setResult({ month, budget: null }); },
    );
    return () => request.abort();
  }, [month, attempt]);

  const current = result?.month === month ? result : null;
  return {
    budget: current?.budget ?? null,
    loadFailed: current !== null && current.budget === null,
    retry() { setResult(null); setAttempt(previous => previous + 1); },
    update(budget: MonthlyBudget) {
      setResult(previous => previous?.month === month ? { month, budget } : previous);
    },
  };
}

export function OverallBudget({ lang, month, isOwner, spent, state }: {
  lang: Language; month: string; isOwner: boolean; spent: string; state: ReturnType<typeof useMonthlyBudget>;
}) {
  const t = budgetCopy[lang];
  const { budget, loadFailed, retry, update } = state;
  const [editing, setEditing] = useState(false);
  if (loadFailed) return <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-coral-soft p-2 text-sm text-foreground">
    <span role="alert">{t.loadFailed}</span>
    <Button variant="outline" className="rounded-full" onClick={retry}>{copy[lang].retry}</Button>
  </div>;
  if (!budget) return <p role="status" className="text-sm">{t.loading}</p>;

  const limit = budget.overallLimit;
  return <>
    {limit !== null && <BudgetProgress lang={lang} spent={spent} limit={limit} />}
    {isOwner && <Button variant="outline" className="mt-2 rounded-full bg-card text-foreground" aria-haspopup="dialog" onClick={() => setEditing(true)}>
      {hasBudgetLimits(budget) ? t.edit : t.set}
    </Button>}
    {editing && <BudgetEditor lang={lang} month={month} canSave={isOwner} initialBudget={budget} onUpdate={update} onClose={() => setEditing(false)} />}
  </>;
}

export function BudgetProgress({ lang, limit, spent, category }: {
  lang: Language; limit: string; spent: string; category?: string;
}) {
  const t = budgetCopy[lang];
  const progress = budgetProgress(spent, limit);
  return <div className="mt-3 grid min-w-0 gap-2 text-sm">
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="min-w-0">{category === undefined ? t.label : t.categoryLimit} <AnimatedUsdAmount value={limit} minimumFractionDigits={2}
          localizedCurrency={lang} className="money whitespace-normal [overflow-wrap:anywhere]" /></span>
        <bdi dir="ltr" className="money font-semibold">{new Intl.NumberFormat(displayLocale(lang), { style: "percent", maximumFractionDigits: 2 }).format(progress.percent / 100)}</bdi>
      </div>
      <div role="progressbar" aria-label={category === undefined ? t.progress : `${t.categoryProgress} ${category}`} aria-valuenow={progress.percent}
        className={`h-2.5 overflow-hidden rounded-full ${category === undefined ? "bg-primary-foreground/20" : "bg-muted"}`}>
        <div className="budget-progress-fill h-full rounded-full bg-[var(--brand-gold)]"
          style={{ "--budget-fill": `${progress.percent}%` } as CSSProperties} />
      </div>
      <p className={progress.status === "over" ? "w-fit max-w-full rounded-xl bg-coral-soft px-3 py-1 font-semibold text-destructive" : "font-semibold"}>
        {t[progress.status]} {progress.status !== "atLimit" && <AnimatedUsdAmount value={progress.difference} minimumFractionDigits={2}
          localizedCurrency={lang} className="money whitespace-normal [overflow-wrap:anywhere]" />}
      </p>
  </div>;
}

type BudgetOperation = "save" | "review" | "copy";

function BudgetEditor({ lang, month, canSave, initialBudget, onUpdate, onClose }: {
  lang: Language; month: string; canSave: boolean; initialBudget: MonthlyBudget; onUpdate: (budget: MonthlyBudget) => void; onClose: () => void;
}) {
  const t = budgetCopy[lang];
  const copyText = previousBudgetCopy[lang];
  const common = copy[lang];
  const { showSuccess } = useActionFeedback();
  const catalog = useWorkspaceCategories();
  const resolve = useCategoryResolver();
  const id = useId();
  const [baseline, setBaseline] = useState(initialBudget);
  const [overallEdit, setOverallEdit] = useState<string | null>(null);
  const [categoryEdits, setCategoryEdits] = useState<Record<string, { value: string; label: CatalogCategory | string }>>({});
  const [pending, setPending] = useState<BudgetOperation | null>(null);
  const busy = pending !== null;
  const submitting = useRef(false);
  const [invalid, setInvalid] = useState(false);
  const [categoryErrors, setCategoryErrors] = useState<Record<string, "amount" | "budget-category-unavailable">>({});
  const [discard, setDiscard] = useState(false);
  const [replaceDraft, setReplaceDraft] = useState(false);
  const [failure, setFailure] = useState<{ code: unknown; reviewFailed?: boolean; copyFailed?: boolean } | null>(null);
  const [needsReview, setNeedsReview] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const canCopy = canSave && !hasBudgetLimits(baseline);
  const previousBudget = usePreviousBudgetCopy(month, canCopy);
  const dialog = useModalDialog(requestClose);
  const monthLabel = <time dateTime={month} dir="ltr" className="money"><bdi>{readableDate(month, lang, true)}</bdi></time>;
  const draft = overallEdit ?? baseline.overallLimit ?? "";
  const amount = parseBudgetLimit(draft);
  const dirty = amount !== baseline.overallLimit || Object.entries(categoryEdits)
    .some(([id, { value }]) => parseBudgetLimit(value) !== (baseline.categoryLimits[id] ?? null));
  const categoryDraft = { ...baseline.categoryLimits, ...Object.fromEntries(Object.entries(categoryEdits).map(([id, edit]) => [id, edit.value])) };
  const categoryIds = new Set([
    ...(catalog.data?.categories.filter(category => category.type === "expense" && !category.archived).map(category => category.id) ?? []),
    ...Object.keys(baseline.categoryLimits),
    ...Object.keys(categoryEdits).filter(id => categoryEdits[id].value !== ""),
  ]);
  const categories = [...categoryIds].map(categoryId => {
    const current = resolve(categoryId);
    const label = typeof current === "string" ? categoryEdits[categoryId]?.label ?? current : current;
    return { categoryId, current, label, name: categoryName(label, lang) };
  }).sort((a, b) => a.name.localeCompare(b.name, lang));

  function editCategory(categoryId: string, label: CatalogCategory | string, value: string) {
    setCategoryEdits(previous => ({ ...previous, [categoryId]: { value, label } }));
    setCategoryErrors(previous => Object.fromEntries(Object.entries(previous).filter(([id]) => id !== categoryId)));
  }

  function close() {
    dialog.ref.current?.close();
    onClose();
  }

  function requestClose() {
    if (submitting.current) return;
    if (dirty) setDiscard(true);
    else close();
  }

  function setOperation(operation: BudgetOperation | null) {
    submitting.current = operation !== null;
    setPending(operation);
  }

  async function copyPrevious() {
    setReplaceDraft(false);
    if (!canCopy || submitting.current || needsReview) return;
    setOperation("copy");
    try {
      // Recheck in case a Category or either month changed while the editor was open.
      const latest = await api.previousMonthlyBudget(month);
      previousBudget.setOffer(latest);
      if (latest.status !== "ready") return;
      const { overallLimit, categoryLimits } = latest.limits;
      setOverallEdit(overallLimit);
      setCategoryEdits(Object.fromEntries(Object.entries(categoryLimits).map(([id, value]) => [id, { value, label: resolve(id) }])));
      setInvalid(false);
      setCategoryErrors({});
      catalog.refresh();
      showSuccess({ title: copyText.copied, detail: monthLabel });
    } catch (error) {
      setFailure({ code: failureCode(error), copyFailed: true });
    } finally {
      setOperation(null);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave || submitting.current || needsReview || !dirty) return;
    const invalidCategories = Object.entries(categoryDraft).filter(([, value]) => parseBudgetLimit(value) === undefined);
    setInvalid(amount === undefined);
    setCategoryErrors(Object.fromEntries(invalidCategories.map(([id]) => [id, "amount"])));
    if (amount === undefined || invalidCategories.length) return;
    setOperation("save");
    try {
      const saved = await api.saveMonthlyBudget(month, { overallLimit: draft, categoryLimits: categoryDraft, revision: baseline.revision });
      onUpdate(saved);
      catalog.refresh();
      close();
      showSuccess({ title: hasBudgetLimits(saved) ? t.saved : t.cleared, detail: monthLabel });
    } catch (error) {
      const code = failureCode(error);
      if (error instanceof ApiError && error.categoryIds?.length && (code === "amount" || code === "budget-category-unavailable")) {
        setCategoryErrors(Object.fromEntries(error.categoryIds.map(id => [id, code])));
        if (code === "budget-category-unavailable") catalog.refresh();
      } else if (code === "amount") setInvalid(true);
      else {
        setNeedsReview(code === "conflict" || code === "unavailable");
        setFailure({ code });
      }
    } finally {
      setOperation(null);
    }
  }

  async function review() {
    if (submitting.current) return;
    setOperation("review");
    try {
      const latest = await api.monthlyBudget(month);
      if (amount === baseline.overallLimit) setOverallEdit(null);
      setCategoryEdits(edits => Object.fromEntries(Object.entries(edits)
        .filter(([id, { value }]) => parseBudgetLimit(value) !== (baseline.categoryLimits[id] ?? null))));
      setBaseline(latest);
      onUpdate(latest);
      setNeedsReview(false);
      setReviewed(true);
      setFailure(null);
      catalog.refresh();
      if (!hasBudgetLimits(latest)) previousBudget.retry();
    } catch (error) {
      setFailure({ code: failureCode(error), reviewFailed: true });
    } finally {
      setOperation(null);
    }
  }

  return <dialog {...dialog} className="expense-dialog text-foreground" aria-labelledby={`${id}-title`}>
    <form className="expense-dialog-body grid gap-4" noValidate onSubmit={save}>
      <div>
        <h2 id={`${id}-title`} className="text-xl font-semibold">{hasBudgetLimits(initialBudget) ? t.edit : t.set}</h2>
        <p className="text-sm text-muted-foreground">{monthLabel}</p>
      </div>
      {canCopy && <PreviousBudgetCopy lang={lang} offer={previousBudget.offer} disabled={busy || needsReview} copying={pending === "copy"}
        onRetry={previousBudget.retry} onCopy={() => { if (dirty) setReplaceDraft(true); else void copyPrevious(); }}
        onReview={review} reviewLabel={t.review} />}
      {reviewed && <section className="grid gap-2 rounded-xl bg-gold-soft p-3 text-sm" aria-labelledby={`${id}-reviewed`}>
        <h3 id={`${id}-reviewed`} role="status" className="font-semibold">{t.reviewed}</h3>
        <p>{t.label} · {baseline.overallLimit === null ? t.noLimit : <BudgetAmount value={baseline.overallLimit} lang={lang} />}</p>
        {Object.entries(baseline.categoryLimits).map(([categoryId, value]) => <p key={categoryId} className="flex flex-wrap items-center gap-2">
          <CategoryLabel category={categoryId} lang={lang} /> <BudgetAmount value={value} lang={lang} />
        </p>)}
      </section>}
      <label className="grid min-w-0 gap-1.5 text-sm font-semibold">
        {t.label}
        <Input autoFocus dir="ltr" className="money rounded-xl font-normal" inputMode="decimal" autoComplete="off" maxLength={64}
          value={draft} disabled={busy} readOnly={!canSave} aria-describedby={`${id}-hint${invalid ? ` ${id}-error` : ""}`} aria-invalid={invalid}
          onChange={event => { setOverallEdit(event.target.value); setInvalid(false); }} />
      </label>
      <p id={`${id}-hint`} className="text-sm text-muted-foreground">{canSave ? t.hint : t.ownerOnly}</p>
      {invalid && <p id={`${id}-error`} role="alert" className="text-sm text-destructive">{t.invalid}</p>}
      <fieldset className="grid min-w-0 gap-2 border-t border-border">
        <legend className="pe-2 text-sm font-semibold">{t.categoryLimits}</legend>
        {catalog.error
          ? <div className="flex flex-wrap items-center gap-2"><p role="alert" className="text-sm text-destructive">{errorMessage(catalog.error, lang)}</p>
            <Button type="button" variant="outline" onClick={catalog.refresh}>{common.retry}</Button></div>
          : catalog.data === null && <p role="status" className="text-sm text-muted-foreground">{common.loading}</p>}
        {Object.values(categoryErrors).includes("budget-category-unavailable") && <p role="alert" className="text-sm text-destructive">{t.categoryFieldsUnavailable}</p>}
        {categories.map(({ categoryId, current, label, name }) => {
          const value = categoryDraft[categoryId] ?? "";
          const saved = baseline.categoryLimits[categoryId];
          const archived = typeof current !== "string" && current.archived;
          const issue = categoryErrors[categoryId];
          const rejected = issue === "budget-category-unavailable";
          const available = typeof current !== "string" && !archived && current.type === "expense" &&
            !(rejected && (catalog.loading || catalog.error !== null));
          const errorId = `${id}-${categoryId}-error`;
          const fieldError = issue === "amount" ? t.invalid : issue ? (archived ? errorMessage(issue, lang) : t.categoryUnavailable) : null;
          return <div key={categoryId} className="grid gap-1.5 rounded-xl border border-border p-2.5">
            <label className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(5rem,40%)] items-center gap-2 text-sm font-semibold">
              <span className="grid gap-1"><CategoryLabel category={label} lang={lang} />
                {archived && <span className="text-xs font-normal text-muted-foreground">{common.archivedCategories}</span>}</span>
              <Input dir="ltr" className="money rounded-xl font-normal" inputMode="decimal" autoComplete="off" maxLength={64}
                aria-label={name} value={value} disabled={busy} readOnly={!canSave || !available}
                aria-invalid={Boolean(issue)} aria-describedby={fieldError ? errorId : undefined}
                onChange={event => editCategory(categoryId, label, event.target.value)} />
            </label>
            {fieldError && <p id={errorId} role="alert" className="text-sm text-destructive">{fieldError}</p>}
            {canSave && (!available || rejected) && <div className="flex flex-wrap gap-2">
              {value !== "" && <Button type="button" variant="outline" disabled={busy} aria-label={`${t.removeLimit} · ${name}`} onClick={() => editCategory(categoryId, label, "")}>{t.removeLimit}</Button>}
              {saved !== undefined && parseBudgetLimit(value) !== saved &&
                <Button type="button" variant="outline" disabled={busy} aria-label={`${t.keepLimit} · ${name}`} onClick={() => editCategory(categoryId, label, saved)}>{t.keepLimit}</Button>}
            </div>}
          </div>;
        })}
      </fieldset>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" className="rounded-full" onClick={requestClose} disabled={busy}>{common.cancel}</Button>
        {canSave && (needsReview ? <Button type="button" onClick={review} disabled={busy}>{t.review}</Button>
          : <Button type="submit" disabled={busy || !dirty}>{pending === "save" ? common.saving : t.save}</Button>)}
      </div>
    </form>
    {discard && <ActionFeedbackDialog lang={lang} title={t.discard} description={t.discardDetail} warning onDismiss={() => setDiscard(false)}
      actions={<><Button variant="outline" onClick={() => setDiscard(false)}>{common.backToDraft}</Button>
        <Button variant="destructive" onClick={close}>{t.discardAction}</Button></>} />}
    {replaceDraft && <ActionFeedbackDialog lang={lang} title={copyText.replace} description={copyText.replaceDetail} warning onDismiss={() => setReplaceDraft(false)}
      actions={<><Button variant="outline" onClick={() => setReplaceDraft(false)}>{common.backToDraft}</Button>
        <Button onClick={copyPrevious}>{copyText.action}</Button></>} />}
    {failure && <ActionErrorDialog lang={lang} title={failure.copyFailed ? copyText.failed : failure.reviewFailed ? t.loadFailed : t.saveFailed}
      description={failure.copyFailed || failure.reviewFailed ? errorMessage(failure.code, lang) : failure.code === "conflict" ? t.conflict : needsReview ? t.uncertain : errorMessage(failure.code, lang)}
      pending={busy} onDismiss={() => setFailure(null)} actions={<>
        <Button variant="outline" onClick={() => setFailure(null)} disabled={busy}>{common.backToDraft}</Button>
        {canSave && needsReview && <Button onClick={review} disabled={busy}>{t.review}</Button>}
      </>} />}
  </dialog>;
}
