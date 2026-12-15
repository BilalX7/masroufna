import { X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { expenseNoteMaxLength, suggestedRate, type Category, type Currency, type Expense, type ExpenseDetails, type Language, type Parent } from "../shared/expenses.ts";
import { latinDigits, parseAmount, parsePaymentRate, usdEquivalent } from "../shared/money.ts";
import { api, failureCode } from "./api.ts";
import { copy, dateToday, displayLocale, errorMessage, parentName } from "./copy.ts";
import { Amount } from "./components/Amount.tsx";
import { CategoryPicker } from "./components/CategoryPicker.tsx";
import { Button, Input, Select } from "./components/ui.tsx";
import { ExpenseQuickEntry } from "./ExpenseQuickEntry.tsx";
import { CorrectionHistory } from "./CorrectionHistory.tsx";
import type { ExpenseSuggestion } from "./expense-suggestions.ts";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="grid min-w-0 gap-1.5"><span className="text-sm font-semibold">{label}</span>{children}</label>;
}

function ChoicePills<Value extends string>({ label, name, value, choices, onChange, invalid }: {
  label: string;
  name: string;
  value: Value | "";
  choices: { value: Value; label: string; accessibleLabel?: string }[];
  onChange: (value: Value) => void;
  invalid?: boolean;
}) {
  return <fieldset className="min-w-0" aria-invalid={invalid || undefined}>
    <legend className="mb-1.5 text-sm font-semibold">{label}</legend>
    <div className="expense-choices flex gap-1">
      {choices.map(choice => <label key={choice.value} className="min-w-0 flex-1">
        <input type="radio" className="peer sr-only" name={name} value={choice.value} checked={value === choice.value}
          onChange={() => onChange(choice.value)} aria-label={choice.accessibleLabel} />
        <span className="expense-choice">{choice.label}</span>
      </label>)}
    </div>
  </fieldset>;
}

export function ExpenseForm({ lang, parent, parents, expense, audioTranscription, onSaved, onBack }: {
  lang: Language; parent: Parent; parents: Parent[]; expense?: ExpenseDetails;
  audioTranscription?: boolean;
  onSaved: (expense: Expense) => void; onBack: () => void;
}) {
  const t = copy[lang];
  const originalPayment = expense?.payment;
  const [draft, setDraft] = useState({
    amount: originalPayment?.originalAmount ?? "",
    currency: (originalPayment?.currency ?? "USD") as Currency | "",
    rate: originalPayment?.rate ?? suggestedRate,
    category: expense?.category ?? ("" as Category | ""),
    payerId: originalPayment?.payer.id ?? parent.id,
    paidOn: originalPayment?.paidOn ?? dateToday(),
    note: expense?.note ?? "",
  });
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const activeForm = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const pointerOnBackdrop = useRef(false);
  useEffect(() => {
    activeForm.current = true;
    const modal = dialog.current;
    modal?.showModal();
    return () => {
      activeForm.current = false;
      modal?.close();
    };
  }, []);
  const set = <K extends keyof typeof draft>(key: K, value: typeof draft[K]) => {
    setDraft(previous => ({ ...previous, [key]: value }));
    setError(null);
  };
  const lbp = draft.currency === "LBP";
  const amount = parseAmount(draft.amount);
  const rate = lbp ? parsePaymentRate(draft.rate) : null;
  const originalPayer = originalPayment?.payer;
  const payerOptions = originalPayer && !parents.some(person => person.id === originalPayer.id)
    ? [...parents, originalPayer] : parents;
  const payerSelected = payerOptions.some(person => person.id === draft.payerId);

  function dismiss() {
    if (busy) return;
    dialog.current?.close();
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
    if (busy) return;
    if (!amount) { setError("amount"); return; }
    if (!draft.currency) { setError("currency"); return; }
    if (lbp && !rate) { setError("rate"); return; }
    if (!draft.category) { setError("category"); return; }
    if (!payerSelected) { setError("payer"); return; }
    setBusy(true);
    setError(null);
    try {
      const input = { ...draft, currency: draft.currency, category: draft.category, amount, rate: rate ?? undefined };
      const saved = expense
        ? await api.correct(expense.id, { ...input, revision: expense.revision })
        : await api.record(input);
      if (activeForm.current) {
        dialog.current?.close();
        onSaved(saved);
      }
    } catch (failure) {
      if (activeForm.current) setError(failureCode(failure));
    } finally {
      if (activeForm.current) setBusy(false);
    }
  }

  const amountField = <Field label={t.amount}><Input autoComplete="off" dir="ltr" className="numerals text-xl! font-semibold!" inputMode="decimal" placeholder={expense ? undefined : "0"} value={draft.amount} onChange={e => set("amount", latinDigits(e.target.value))} aria-invalid={error === "amount" || undefined} required maxLength={32} /></Field>;
  const rateField = <Field label={t.rate}><Input dir="ltr" inputMode="decimal" className="numerals" value={draft.rate} onChange={e => set("rate", latinDigits(e.target.value))} aria-invalid={error === "rate" || undefined} required maxLength={32} /></Field>;
  const dateField = <Field label={t.date}><Input type="date" dir="ltr" lang={displayLocale(lang)} className="date-control" value={draft.paidOn} onChange={e => set("paidOn", e.target.value)} aria-invalid={error === "payment-date" || undefined} required /></Field>;
  const equivalence = lbp && amount && rate && <div className="expense-equivalence flex flex-wrap items-baseline justify-between gap-2 rounded-lg bg-[#e2f3e6] px-3 py-2 text-primary" role="status">
    <span className="text-sm">{t.usdEquivalent}</span><Amount value={usdEquivalent(amount, rate)} currency="USD" minimumFractionDigits={2} className="font-bold" />
  </div>;
  const categoryField = <CategoryPicker lang={lang} value={draft.category} invalid={error === "category"}
    onChange={value => set("category", value)} />;
  const noteField = <Field label={t.optionalNote}>
    <Input className="expense-note" dir="auto" placeholder={t.notePlaceholder} value={draft.note} maxLength={expenseNoteMaxLength}
      aria-invalid={error === "note" || undefined} onChange={event => set("note", event.target.value)} />
  </Field>;
  const saveButton = <Button type="submit" disabled={busy} className="flex-1">{busy ? t.saving : expense ? t.saveCorrection : t.save}</Button>;
  const cancelButton = <Button variant={expense ? "outline" : "ghost"} disabled={busy} onClick={dismiss}>{t.cancel}</Button>;

  const form = <form className={`grid ${expense ? "gap-5" : "gap-4"}`} onSubmit={save} noValidate>
    {expense ? <>
      <div className="money-entry grid gap-3">
        <div className="field-grid amount-controls">
          {amountField}
          <Field label={t.currency}><Select dir="ltr" value={draft.currency} onChange={e => set("currency", e.target.value === "LBP" ? "LBP" : "USD")}><option value="USD">USD</option><option value="LBP">LBP</option></Select></Field>
        </div>
        {lbp && rateField}
        {equivalence}
      </div>
      <div className="field-grid">
        {categoryField}
        <Field label={t.payer}><Select value={payerSelected ? draft.payerId : ""} onChange={e => set("payerId", e.target.value)} aria-invalid={error === "payer" || undefined} required>
          {!payerSelected && <option value="" disabled>{t.choosePayer}</option>}
          {payerOptions.map(person => <option key={person.id} value={person.id}>{parentName(person, lang)}</option>)}
        </Select></Field>
      </div>
      {dateField}
      {noteField}
    </> : <>
      <ExpenseQuickEntry lang={lang} busy={busy} audioTranscription={audioTranscription} onApply={applySuggestion} />
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        {amountField}
        <ChoicePills<Currency> label={t.currency} name="expense-currency" value={draft.currency} invalid={error === "currency"}
          onChange={value => set("currency", value)} choices={[
            { value: "USD", label: "$", accessibleLabel: t.currencyName.USD },
            { value: "LBP", label: "L.L.", accessibleLabel: t.currencyName.LBP },
          ]} />
      </div>
      {equivalence}
      <div className={lbp ? "field-grid expense-payment-fields" : undefined}>
        {lbp && rateField}
        {dateField}
      </div>
      {categoryField}
      {noteField}
      <ChoicePills label={t.payer} name="expense-payer" value={draft.payerId} invalid={error === "payer"}
        onChange={value => set("payerId", value)} choices={payerOptions.map(person => ({ value: person.id, label: parentName(person, lang) }))} />
    </>}
      {error !== null && <p role="alert" className="rounded-lg bg-destructive-surface px-3 py-2 text-sm text-destructive">{errorMessage(error, lang)}</p>}
      <div className="flex flex-wrap gap-2">
        {expense ? <>{saveButton}{cancelButton}</> : <>{cancelButton}{saveButton}</>}
      </div>
    </form>

  if (expense) return <section aria-labelledby="expense-title" className="page-card p-4 sm:p-7">
    <h1 id="expense-title" className="mb-5 text-3xl font-bold">{t.editExpense}</h1>
    {form}
    <CorrectionHistory corrections={expense.corrections} recorder={expense.recorder} lang={lang} />
  </section>;

  return <dialog ref={dialog} aria-labelledby="expense-title" className="expense-dialog"
    onCancel={event => { event.preventDefault(); dismiss(); }}
    onPointerDown={event => { pointerOnBackdrop.current = event.target === event.currentTarget; }}
    onClick={event => {
      if (pointerOnBackdrop.current && event.target === event.currentTarget) dismiss();
      pointerOnBackdrop.current = false;
    }}>
    <div className="expense-dialog-body grid gap-4">
      <div dir="ltr" className="flex items-start justify-between gap-3">
        <h2 id="expense-title" dir="auto" className="text-xl font-semibold">{t.addExpense}</h2>
        <Button autoFocus aria-label={t.close} variant="ghost" className="expense-dialog-close" disabled={busy} onClick={dismiss}>
          <X size={17} aria-hidden />
        </Button>
      </div>
      {form}
    </div>
  </dialog>;
}
