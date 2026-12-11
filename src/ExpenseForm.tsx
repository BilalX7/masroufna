import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { categories, suggestedRate, type Category, type Currency, type Expense, type Language, type Parent } from "../shared/expenses.ts";
import { parseAmount, parsePaymentRate, usdEquivalent } from "../shared/money.ts";
import { api, failureCode } from "./api.ts";
import { copy, dateToday, errorMessage, parentName } from "./copy.ts";
import { Amount } from "./components/Amount.tsx";
import { Button, Input, Select } from "./components/ui.tsx";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="grid min-w-0 gap-1.5"><span className="text-sm font-semibold">{label}</span>{children}</label>;
}

export function ExpenseForm({ lang, parent, parents, expense, onSaved, onBack }: {
  lang: Language; parent: Parent; parents: Parent[]; expense?: Expense;
  onSaved: (expense: Expense) => void; onBack: () => void;
}) {
  const t = copy[lang];
  const originalPayment = expense?.payment;
  const [draft, setDraft] = useState({
    amount: originalPayment?.originalAmount ?? "",
    currency: originalPayment?.currency ?? ("USD" as Currency),
    rate: originalPayment?.rate ?? suggestedRate,
    category: expense?.category ?? ("" as Category | ""),
    payerId: originalPayment?.payer.id ?? parent.id,
    paidOn: originalPayment?.paidOn ?? dateToday(),
    billingFrom: expense?.billingMonths?.from ?? "",
    billingThrough: expense?.billingMonths?.through ?? "",
  });
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const activeForm = useRef(false);
  useEffect(() => {
    activeForm.current = true;
    return () => { activeForm.current = false; };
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

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!amount) { setError("amount"); return; }
    if (lbp && !rate) { setError("rate"); return; }
    if (!draft.category) { setError("category"); return; }
    setBusy(true);
    setError(null);
    try {
      const input = { ...draft, category: draft.category, amount, rate: rate ?? undefined };
      const saved = expense
        ? await api.correct(expense.id, { ...input, revision: expense.revision })
        : await api.record(input);
      if (activeForm.current) onSaved(saved);
    } catch (failure) {
      if (activeForm.current) setError(failureCode(failure));
    } finally {
      if (activeForm.current) setBusy(false);
    }
  }

  return <section aria-labelledby="expense-title" className="page-card p-4 sm:p-7">
    <h1 id="expense-title" className="mb-5 text-3xl font-bold">{expense ? t.editExpense : t.addExpense}</h1>
    <form className="grid gap-5" onSubmit={save} noValidate>
      <div className="money-entry grid gap-3">
        <div className="field-grid amount-controls">
          <Field label={t.amount}><Input autoComplete="off" dir="ltr" className="numerals text-xl! font-semibold!" inputMode="decimal" value={draft.amount} onChange={e => set("amount", e.target.value)} aria-invalid={error === "amount" || undefined} required maxLength={32} /></Field>
          <Field label={t.currency}><Select dir="ltr" value={draft.currency} onChange={e => set("currency", e.target.value === "LBP" ? "LBP" : "USD")}><option value="USD">USD</option><option value="LBP">LBP</option></Select></Field>
        </div>
        {lbp && <>
          <Field label={t.rate}><Input dir="ltr" inputMode="decimal" className="numerals" value={draft.rate} onChange={e => set("rate", e.target.value)} aria-invalid={error === "rate" || undefined} required maxLength={32} /></Field>
          {amount && rate && <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg bg-[#e2f3e6] px-3 py-2 text-primary" role="status">
            <span className="text-sm">{t.usdEquivalent}</span><Amount value={usdEquivalent(amount, rate)} currency="USD" lang={lang} minimumFractionDigits={2} className="font-bold" />
          </div>}
        </>}
      </div>
      <div className="field-grid">
        <Field label={t.category}><Select value={draft.category} onChange={e => set("category", e.target.value as Category | "")} aria-invalid={error === "category" || undefined} required>
          <option value="">{t.chooseCategory}</option>{Object.entries(categories).map(([id, name]) => <option key={id} value={id}>{name[lang]}</option>)}
        </Select></Field>
        <Field label={t.payer}><Select value={draft.payerId} onChange={e => set("payerId", e.target.value)} aria-invalid={error === "payer" || undefined} required>
          {payerOptions.map(person => <option key={person.id} value={person.id}>{parentName(person, lang)}</option>)}
        </Select></Field>
      </div>
      <Field label={t.date}><Input type="date" dir="ltr" className="date-control" value={draft.paidOn} onChange={e => set("paidOn", e.target.value)} aria-invalid={error === "payment-date" || undefined} required /></Field>
      <fieldset className="min-w-0 border-t border-border pt-3">
        <legend className="pe-2 text-sm font-semibold">{t.billingMonths} <span className="font-normal text-muted-foreground">({t.optional})</span></legend>
        <div className="grid gap-3 min-[420px]:grid-cols-2">
          <Field label={t.from}><Input type="month" dir="ltr" className="date-control" value={draft.billingFrom} onChange={e => set("billingFrom", e.target.value)} aria-invalid={error === "billing-months" || undefined} /></Field>
          <Field label={t.through}><Input type="month" dir="ltr" className="date-control" value={draft.billingThrough} onChange={e => set("billingThrough", e.target.value)} aria-invalid={error === "billing-months" || undefined} /></Field>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">{t.billingHint}</p>
      </fieldset>
      {error !== null && <p role="alert" className="rounded-lg bg-destructive-surface px-3 py-2 text-sm text-destructive">{errorMessage(error, lang)}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy} className="flex-1">{busy ? t.saving : expense ? t.saveCorrection : t.save}</Button>
        <Button variant="outline" disabled={busy} onClick={onBack}>{expense ? t.cancel : t.back}</Button>
      </div>
    </form>
  </section>;
}
