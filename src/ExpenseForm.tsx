import { X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { expenseNoteMaxLength, type Currency, type Expense, type ExpenseInput, type ExpenseMutation, type ExpenseDetails, type Language, type Parent } from "../shared/expenses.ts";
import { latinDigits, parseAmount, parseExchangeRate } from "../shared/money.ts";
import { isCalendarDate } from "../shared/calendar.ts";
import { api, balanceWarning, failureCode } from "./api.ts";
import { useWalletAssignment } from "./WalletSelection.tsx";
import { WalletBalanceReview } from "./WalletBalanceReview.tsx";
import type { ProjectedWalletBalance } from "../shared/wallets.ts";
import { copy, dateToday, displayLocale, errorMessage, parentName } from "./copy.ts";
import { Amount, UsdEquivalentPreview } from "./components/Amount.tsx";
import { categoryName } from "./components/CategoryMark.tsx";
import { useActionFeedback } from "./components/ActionFeedback.tsx";
import { ExpenseSaveFeedback, type RecordSaveFailure } from "./TransactionSaveFeedback.tsx";
import { CorrectionSaveFeedback, correctionFailure, type CorrectionFailure } from "./CorrectionSaveFeedback.tsx";
import { CategoryPicker } from "./components/CategoryPicker.tsx";
import { ChoicePills, CurrencyPills } from "./components/ChoicePills.tsx";
import { Button, Input, Select } from "./components/ui.tsx";
import { ExpenseQuickEntry } from "./ExpenseQuickEntry.tsx";
import { CorrectionHistory } from "./CorrectionHistory.tsx";
import type { ExpenseSuggestion } from "./expense-suggestions.ts";
import { useModalDialog } from "./components/useModalDialog.ts";
import { useWorkspaceCategories } from "./WorkspaceCategories.tsx";
import { assignableCatalogCategories } from "../shared/categories.ts";
import { useTransactionRate } from "./useWorkspaceExchangeRate.ts";
import { ReferenceRateStatus } from "./ReferenceRateStatus.tsx";
import { useQuickCategoryCreation } from "./useQuickCategoryCreation.tsx";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="grid min-w-0 gap-1.5"><span className="text-sm font-semibold">{label}</span>{children}</label>;
}

export function ExpenseForm({ lang, parent, parents, expense, audioTranscription, onSaved, onBack, onReviewCurrent, isOwner }: {
  lang: Language; parent: Parent; parents: Parent[]; expense?: ExpenseDetails; isOwner: boolean;
  audioTranscription?: boolean;
  onSaved: (expense: Expense) => void; onBack: () => void;
  onReviewCurrent?: () => void;
}) {
  const t = copy[lang];
  const { data, refresh } = useWorkspaceCategories();
  const [reviewedExpense, setReviewedExpense] = useState(expense);
  const originalPayment = reviewedExpense?.payment;
  const entryRate = useTransactionRate(expense?.payment.rate);
  const [draft, setDraft] = useState({
    amount: originalPayment?.originalAmount ?? "",
    currency: (originalPayment?.currency ?? "USD") as Currency | "",
    category: expense?.category ?? "",
    payerId: originalPayment?.payer.id ?? parent.id,
    paidOn: originalPayment?.paidOn ?? dateToday(),
    note: expense?.note ?? "",
  });
  const [error, setError] = useState<unknown>(null);
  const [warning, setWarning] = useState<{ input: ExpenseInput; balances: ProjectedWalletBalance[] } | null>(null);
  const [saveFailure, setSaveFailure] = useState<RecordSaveFailure | null>(null);
  const [correctionError, setCorrectionError] = useState<CorrectionFailure | null>(null);
  const [blockedCorrection, setBlockedCorrection] = useState<CorrectionFailure | null>(null);
  const [unconfirmed, setUnconfirmed] = useState<Extract<RecordSaveFailure, { type: "uncertain" }> | null>(null);
  const { showSuccess } = useActionFeedback();
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const submissionId = useRef<string | undefined>(undefined);
  const submitButton = useRef<HTMLButtonElement>(null);
  const activeForm = useRef(false);
  const dialog = useModalDialog(dismiss);
  useEffect(() => {
    activeForm.current = true;
    return () => { activeForm.current = false; };
  }, []);
  const set = <K extends keyof typeof draft>(key: K, value: typeof draft[K]) => {
    setDraft(previous => ({ ...previous, [key]: value }));
    setError(null);
  };
  const quickCategory = useQuickCategoryCreation(lang, "expense", id => set("category", id));
  const lbp = draft.currency === "LBP";
  const amount = parseAmount(draft.amount);
  const rate = lbp ? parseExchangeRate(entryRate.value) : null;
  const wallet = useWalletAssignment({ lang, currency: draft.currency || "USD", effectiveDate: draft.paidOn, kind: "expense",
    signedAmount: amount ? `-${amount}` : null, current: originalPayment && { currency: originalPayment.currency, effectiveDate: originalPayment.paidOn, wallet: originalPayment.wallet, signedAmount: `-${originalPayment.originalAmount}` },
    isOwner, error, clearError: () => setError(null) });
  const originalPayer = originalPayment?.payer;
  const payerOptions = originalPayer && !parents.some(person => person.id === originalPayer.id)
    ? [...parents, originalPayer] : parents;
  const payerSelected = payerOptions.some(person => person.id === draft.payerId);

  function dismiss() {
    if (submitting.current || quickCategory.creating || wallet.creating || warning || saveFailure || correctionError) return;
    dialog.ref.current?.close();
    onBack();
  }

  function applySuggestion(suggestion: ExpenseSuggestion) {
    setDraft(previous => ({
      ...previous,
      amount: suggestion.amount ?? previous.amount,
      currency: suggestion.currency ?? (suggestion.amount ? "" : previous.currency),
      category: suggestion.category ?? previous.category,
    }));
    setError(null);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    if (blockedCorrection !== null) { setCorrectionError(blockedCorrection); return; }
    if (unconfirmed !== null) { setSaveFailure(unconfirmed); return; }
    if (!amount) { setError("amount"); return; }
    if (!draft.currency) { setError("currency"); return; }
    if (lbp && !rate) { setError("rate"); return; }
    if (!draft.category || !assignableCatalogCategories(data, "expense", reviewedExpense?.category).some(category => category.id === draft.category)) { setError("category"); refresh(); return; }
    if (!isCalendarDate(draft.paidOn) || (draft.paidOn > dateToday() && (!originalPayment || draft.paidOn !== originalPayment.paidOn || draft.currency !== originalPayment.currency || wallet.assignment.walletId))) { setError("payment-date"); return; }
    if (!payerSelected) { setError("payer"); return; }
    if (wallet.validationError) { setError(wallet.validationError); return; }
    await submit({ ...draft, currency: draft.currency, amount, rate: rate ?? undefined, ...wallet.assignment });
  }

  async function submit(input: ExpenseInput, confirmedBalances?: ProjectedWalletBalance[]) {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError(null);
    try {
      const saved = reviewedExpense
        ? await api.correct(reviewedExpense.id, { ...input, confirmedBalances, revision: reviewedExpense.revision })
        : await api.record({ ...input, confirmedBalances }, submissionId.current ??= crypto.randomUUID());
      if (activeForm.current) {
        finishSave(saved);
      }
    } catch (failure) {
      if (activeForm.current) {
        const code = failureCode(failure);
        const balances = balanceWarning(failure);
        if (balances) { setWarning({ input, balances }); return; }
        setWarning(null);
        if (["wallet-required", "wallet-unavailable", "wallet-opening-inclusion", "wallet-tracking-inactive"].includes(String(code))) {
          setError(code); wallet.refresh(); return;
        }
        if (expense) {
          const failure = correctionFailure(code);
          setError(code);
          if (!["amount", "currency", "rate", "category", "payer", "payment-date", "note"].includes(String(code))) setCorrectionError(failure);
          if (failure.type !== "rejected") setBlockedCorrection(failure);
        }
        else if (["amount", "currency", "rate", "category", "payer", "payment-date", "billing-months", "note", "request", "forbidden", "sign-in", "conflict"].includes(String(code))) {
          setError(code);
          setSaveFailure({ type: "rejected", code });
        } else {
          const uncertain: Extract<RecordSaveFailure, { type: "uncertain" }> = { type: "uncertain", date: draft.paidOn, submissionId: submissionId.current!, used: code === "expense-submission-used" };
          setUnconfirmed(uncertain);
          setSaveFailure(uncertain);
        }
        if (code === "category") refresh();
      }
    } finally {
      submitting.current = false;
      if (activeForm.current) setBusy(false);
    }
  }

  function finishSave(saved: ExpenseMutation) {
    if (!saved?.id || !saved.payment?.originalAmount || !saved.payment.currency) throw new Error("Unconfirmed Expense response");
    const category = data?.categories.find(entry => entry.id === saved.category) ?? saved.category;
    showSuccess({ title: expense ? t.expenseCorrected : t.expenseAdded, detail: <><bdi>{categoryName(category, lang)}</bdi> · <Amount className="money" value={saved.payment.originalAmount} currency={saved.payment.currency} />
      {saved.restoredWallets?.length ? <p>{t.walletRestored} · <bdi>{saved.restoredWallets.join(", ")}</bdi></p> : null}</> });
    dialog.ref.current?.close();
    onSaved(saved);
  }

  const fieldError = (code: string) => error === code && <span role="alert" className="text-sm text-destructive">{errorMessage(code, lang)}</span>;
  const amountField = <Field label={t.amount}><Input autoComplete="off" dir="ltr" className="numerals text-xl! font-semibold!" inputMode="decimal" placeholder={expense ? undefined : "0"} value={draft.amount} onChange={e => set("amount", latinDigits(e.target.value))} aria-invalid={error === "amount" || undefined} required maxLength={32} />{fieldError("amount")}</Field>;
  const rateField = <div className="grid min-w-0 gap-1.5">
    <Field label={t.rate}><Input dir="ltr" inputMode="decimal" className="numerals money" value={entryRate.value}
      onChange={e => { entryRate.setValue(latinDigits(e.target.value)); setError(null); }} aria-invalid={error === "rate" || undefined} required maxLength={64} />{fieldError("rate")}</Field>
    <ReferenceRateStatus lang={lang} reference={entryRate.reference} />
  </div>;
  const dateField = <Field label={t.date}><Input type="date" dir="ltr" lang={displayLocale(lang)} className="date-control" value={draft.paidOn} onChange={e => set("paidOn", e.target.value)} aria-invalid={error === "payment-date" || undefined} required />{fieldError("payment-date")}</Field>;
  const equivalence = lbp && amount && rate && <UsdEquivalentPreview amount={amount} rate={rate} lang={lang} />;
  const categoryField = <CategoryPicker lang={lang} type="expense" value={draft.category} retainedId={reviewedExpense?.category} invalid={error === "category"} disabled={busy} onCreate={quickCategory.open}
    onChange={value => set("category", value)} />;
  const noteField = <Field label={t.optionalNote}>
    <Input className="expense-note" dir="auto" placeholder={t.notePlaceholder} value={draft.note} maxLength={expenseNoteMaxLength}
      aria-invalid={error === "note" || undefined} onChange={event => set("note", event.target.value)} />{fieldError("note")}
  </Field>;
  const saveButton = <Button ref={submitButton} type="submit" disabled={busy} className="flex-1">{busy ? t.saving : unconfirmed || blockedCorrection ? t.reviewRecords : expense ? t.saveCorrection : t.save}</Button>;
  const cancelButton = <Button variant={expense ? "outline" : "ghost"} disabled={busy} onClick={dismiss}>{t.cancel}</Button>;

  const form = <form className={`grid ${expense ? "gap-5" : "gap-4"}`} onSubmit={save} noValidate>
    {expense ? <>
      <div className="money-entry grid gap-3">
        <div className="field-grid amount-controls">
          {amountField}
          <Field label={t.currency}><Select dir="ltr" value={draft.currency} onChange={e => set("currency", e.target.value === "LBP" ? "LBP" : "USD")}><option value="USD">USD</option><option value="LBP">LBP</option></Select>{fieldError("currency")}</Field>
        </div>
        {lbp && rateField}
        {equivalence}
      </div>
      <div className="field-grid">
        <div>{categoryField}{fieldError("category")}</div>
        <Field label={t.payer}><Select value={payerSelected ? draft.payerId : ""} onChange={e => set("payerId", e.target.value)} aria-invalid={error === "payer" || undefined} required>
          {!payerSelected && <option value="" disabled>{t.choosePayer}</option>}
          {payerOptions.map(person => <option key={person.id} value={person.id}>{parentName(person, lang)}</option>)}
        </Select>{fieldError("payer")}</Field>
      </div>
      {dateField}
      {draft.currency && wallet.control}
      {noteField}
    </> : <>
      <ExpenseQuickEntry lang={lang} busy={busy} audioTranscription={audioTranscription} onApply={applySuggestion} />
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        {amountField}
        <div><CurrencyPills lang={lang} value={draft.currency} invalid={error === "currency"} onChange={value => set("currency", value)} />{fieldError("currency")}</div>
      </div>
      {equivalence}
      <div className={lbp ? "field-grid stack-narrow" : undefined}>
        {lbp && rateField}
        {dateField}
      </div>
      {draft.currency && wallet.control}
      <div>{categoryField}{fieldError("category")}</div>
      {noteField}
      <ChoicePills label={t.payer} name="expense-payer" value={draft.payerId} invalid={error === "payer"}
        onChange={value => set("payerId", value)} choices={payerOptions.map(person => ({ value: person.id, label: parentName(person, lang) }))} />{fieldError("payer")}
    </>}
      <div className="flex flex-wrap gap-2">
        {expense ? <>{saveButton}{cancelButton}</> : <>{cancelButton}{saveButton}</>}
      </div>
    </form>

  const walletDialogs = <>{wallet.managementDialog}{warning && <WalletBalanceReview lang={lang} balances={warning.balances} busy={busy}
    onCancel={() => setWarning(null)} onConfirm={() => void submit(warning.input, warning.balances)} />}</>;
  if (expense) return <><section aria-labelledby="expense-title" className="page-card p-4 sm:p-7">
    <h1 id="expense-title" className="mb-5 text-3xl font-bold">{t.editExpense}</h1>
    {form}
    <CorrectionHistory corrections={reviewedExpense?.corrections ?? expense.corrections} recorder={expense.recorder} lang={lang} />
  </section>{quickCategory.dialog}{walletDialogs}{correctionError && <CorrectionSaveFeedback lang={lang} kind="expense" failure={correctionError} revision={reviewedExpense?.revision ?? expense.revision}
    lookup={signal => api.lookup(expense.id, signal)} onReviewCurrent={onReviewCurrent ?? onBack} onUseRevision={record => {
      if (!("payment" in record)) return;
      setReviewedExpense(record);
      setBlockedCorrection(null);
      setCorrectionError(null);
      setError(null);
      requestAnimationFrame(() => submitButton.current?.focus());
    }} onDismiss={reviewed => {
      if (reviewed) setBlockedCorrection(null);
      setCorrectionError(null);
      requestAnimationFrame(() => submitButton.current?.focus());
    }} />}</>;

  return <><dialog {...dialog} aria-labelledby="expense-title" className="expense-dialog">
    <div className="expense-dialog-body grid gap-4">
      <div dir="ltr" className="flex items-start justify-between gap-3">
        <h2 id="expense-title" dir="auto" className="text-xl font-semibold">{t.addExpense}</h2>
        <Button autoFocus aria-label={t.close} variant="ghost" className="expense-dialog-close" disabled={busy} onClick={dismiss}>
          <X size={17} aria-hidden />
        </Button>
      </div>
      {form}
    </div>
  </dialog>{quickCategory.dialog}{walletDialogs}{saveFailure && <ExpenseSaveFeedback lang={lang} failure={saveFailure} onSaved={finishSave} onDismiss={reviewed => {
    if (reviewed) setUnconfirmed(null);
    setSaveFailure(null);
    requestAnimationFrame(() => submitButton.current?.focus());
  }} />}</>;
}
