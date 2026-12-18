import { useEffect, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { dateToday, isCalendarDate } from "../shared/calendar.ts";
import type { Currency, Language } from "../shared/expenses.ts";
import { incomeCategories, incomeNoteMaxLength, isIncomeCategory, suggestedIncomeRate, type Income, type IncomeCategory, type IncomeDetails, type IncomeInput } from "../shared/income.ts";
import { latinDigits, parseAmount, parseExchangeRate, usdEquivalent } from "../shared/money.ts";
import { api, failureCode } from "./api.ts";
import { CurrencyPills } from "./components/ChoicePills.tsx";
import { Amount } from "./components/Amount.tsx";
import { CategoryPicker } from "./components/CategoryPicker.tsx";
import { Button, Input, Textarea } from "./components/ui.tsx";
import { copy, displayLocale, errorMessage, numberText } from "./copy.ts";

export function IncomeForm({ lang, correction, onClose, onSaved }: {
  lang: Language; onClose: () => void; onSaved: (entry: Income) => void;
  correction?: { entry: IncomeDetails; onRefresh: () => void };
}) {
  const t = copy[lang];
  const entry = correction?.entry;
  const [amount, setAmount] = useState(entry?.originalAmount ?? "");
  const [currency, setCurrency] = useState<Currency>(entry?.currency ?? "USD");
  const [category, setCategory] = useState<IncomeCategory | "">(isIncomeCategory(entry?.category) ? entry.category : "");
  const [rate, setRate] = useState(() => entry?.rate ?? numberText(suggestedIncomeRate));
  const [receivedOn, setReceivedOn] = useState(() => entry?.receivedOn ?? dateToday());
  const [note, setNote] = useState(entry?.note ?? "");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const amountField = useRef<HTMLInputElement>(null);
  const pointerOnBackdrop = useRef(false);
  const today = dateToday();
  const originalAmount = parseAmount(amount);
  const confirmedRate = currency === "LBP" ? parseExchangeRate(rate) : null;
  const stale = correction && (error === "conflict" || error === "not-found");
  const close = stale ? correction.onRefresh : onClose;

  useEffect(() => {
    const modal = dialog.current;
    modal?.showModal();
    amountField.current?.focus();
    return () => modal?.close();
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || stale) return;
    if (originalAmount === null) {
      setError("amount");
      return;
    }
    if (!category) {
      setError("income-category");
      return;
    }
    let input: IncomeInput = { amount: originalAmount, currency: "USD", receivedOn, note, category };
    if (currency === "LBP") {
      if (confirmedRate === null) {
        setError("rate");
        return;
      }
      input = { ...input, currency, rate: confirmedRate };
    }
    if (!isCalendarDate(receivedOn) || receivedOn > dateToday()) {
      setError("income-date");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      onSaved(await (entry
        ? api.correctIncome(entry.id, { ...input, revision: entry.revision })
        : api.recordIncome(input)));
    } catch (failure) {
      setError(failureCode(failure));
      setBusy(false);
    }
  }

  function changeCurrency(value: Currency) {
    if (entry) {
      setAmount("");
      if (value === "LBP") setRate(entry.rate ?? numberText(suggestedIncomeRate));
    }
    setCurrency(value);
    setError(null);
  }

  return <dialog ref={dialog} className="expense-dialog" aria-labelledby="income-form-title"
    onCancel={event => { event.preventDefault(); if (!busy) close(); }}
    onPointerDown={event => { pointerOnBackdrop.current = event.target === event.currentTarget; }}
    onClick={event => {
      if (!busy && pointerOnBackdrop.current && event.target === event.currentTarget) close();
      pointerOnBackdrop.current = false;
    }}>
    <div className="expense-dialog-body grid gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="income-form-title" className="text-xl font-semibold">{entry ? t.correctIncome : t.addIncome}</h2>
        <Button variant="ghost" className="expense-dialog-close rounded-full" aria-label={t.close} disabled={busy} onClick={close}>
          <X size={17} aria-hidden />
        </Button>
      </div>
      <form onSubmit={save} noValidate className="grid gap-4">
        <fieldset disabled={busy || stale} className="grid min-w-0 gap-4">
          <div className="stack-narrow grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
            <label className="grid min-w-0 gap-1.5 text-sm font-semibold">
              {t.incomeAmount}
              <Input ref={amountField} dir="ltr" inputMode="decimal" required placeholder="0.00" className="money min-h-12 font-normal"
                value={amount} aria-invalid={error === "amount"} onChange={event => { setAmount(latinDigits(event.target.value)); setError(null); }} />
            </label>
            <CurrencyPills lang={lang} value={currency} onChange={changeCurrency} />
          </div>
          {currency === "LBP" && originalAmount !== null && confirmedRate !== null && <div className="expense-equivalence flex flex-wrap items-baseline justify-between gap-2 rounded-lg bg-muted px-3 py-2" role="status">
            <span className="text-sm">{t.usdEquivalent}</span>
            <Amount value={usdEquivalent(originalAmount, confirmedRate)} currency="USD" minimumFractionDigits={2} className="money font-bold" />
          </div>}
          <div className={currency === "LBP" ? "field-grid stack-narrow items-end" : "grid min-w-0"}>
            {currency === "LBP" && <label className="grid min-w-0 gap-1.5 text-sm font-semibold">
              {t.incomeRate}
              <Input dir="ltr" inputMode="decimal" required maxLength={64} className="money font-normal"
                value={rate} aria-invalid={error === "rate"} onChange={event => { setRate(latinDigits(event.target.value)); setError(null); }} />
            </label>}
            <label className="grid min-w-0 gap-1.5 text-sm font-semibold">
              {t.incomeDate}
              <Input type="date" dir="ltr" lang={displayLocale(lang)} required min="0001-01-01" max={today}
                className="date-control money min-w-0 font-normal" value={receivedOn}
                aria-invalid={error === "income-date"} onChange={event => { setReceivedOn(event.target.value); setError(null); }} />
            </label>
          </div>
          <CategoryPicker lang={lang} value={category} options={incomeCategories} invalid={error === "income-category"}
            onChange={value => { setCategory(value); setError(null); }} />
          <label className="grid gap-1.5 text-sm font-semibold">
            {t.optionalNote}
            <Textarea dir="auto" rows={2} maxLength={incomeNoteMaxLength} value={note} className="expense-control resize-y rounded-2xl! font-normal"
              aria-invalid={error === "note"} onChange={event => { setNote(event.target.value); setError(null); }} />
          </label>
        </fieldset>
        {error != null && <p role="alert" className="text-sm text-destructive">
          {stale ? (error === "not-found" ? t.incomeNotFound : t.incomeConflict) : errorMessage(error, lang)}
        </p>}
        <div className="flex flex-wrap justify-end gap-2">
          {stale ? <Button className="flex-1 rounded-full motion-safe:transition-transform motion-safe:active:scale-95" onClick={close}>{t.refreshIncome}</Button> : <>
            <Button variant="ghost" className="rounded-full" disabled={busy} onClick={close}>{t.cancel}</Button>
            <Button type="submit" className="flex-1 rounded-full motion-safe:transition-transform motion-safe:active:scale-95" disabled={busy}>
              {busy ? t.saving : entry ? t.saveCorrection : t.saveIncome}
            </Button>
          </>}
        </div>
      </form>
    </div>
  </dialog>;
}
