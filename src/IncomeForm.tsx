import { useEffect, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { dateToday, isCalendarDate } from "../shared/calendar.ts";
import type { Currency, Language } from "../shared/expenses.ts";
import { incomeNoteMaxLength, suggestedIncomeRate, type Income, type IncomeInput } from "../shared/income.ts";
import { parseAmount, parseExchangeRate } from "../shared/money.ts";
import { api, failureCode } from "./api.ts";
import { ChoicePills } from "./components/ChoicePills.tsx";
import { Button, Input, Textarea } from "./components/ui.tsx";
import { copy, displayLocale, errorMessage, numberText } from "./copy.ts";

export function IncomeForm({ lang, onClose, onSaved }: {
  lang: Language; onClose: () => void; onSaved: (entry: Income) => void;
}) {
  const t = copy[lang];
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState<Currency>("USD");
  const [rate, setRate] = useState(() => numberText(suggestedIncomeRate));
  const [receivedOn, setReceivedOn] = useState(dateToday);
  const [note, setNote] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const amountField = useRef<HTMLInputElement>(null);
  const pointerOnBackdrop = useRef(false);
  const today = dateToday();

  useEffect(() => {
    const modal = dialog.current;
    modal?.showModal();
    amountField.current?.focus();
    return () => modal?.close();
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const originalAmount = parseAmount(amount);
    if (originalAmount === null) {
      setError("amount");
      return;
    }
    let input: IncomeInput = { amount: originalAmount, currency: "USD", receivedOn, note };
    if (currency === "LBP") {
      const confirmedRate = parseExchangeRate(rate);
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
      onSaved(await api.recordIncome(input));
    } catch (failure) {
      setError(failureCode(failure));
      setBusy(false);
    }
  }

  return <dialog ref={dialog} className="expense-dialog" aria-labelledby="income-form-title"
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}
    onPointerDown={event => { pointerOnBackdrop.current = event.target === event.currentTarget; }}
    onClick={event => {
      if (!busy && pointerOnBackdrop.current && event.target === event.currentTarget) onClose();
      pointerOnBackdrop.current = false;
    }}>
    <div className="expense-dialog-body grid gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="income-form-title" className="text-xl font-semibold">{t.addIncome}</h2>
        <Button variant="ghost" className="expense-dialog-close rounded-full" aria-label={t.close} disabled={busy} onClick={onClose}>
          <X size={17} aria-hidden />
        </Button>
      </div>
      <form onSubmit={save} noValidate className="grid gap-4">
        <fieldset disabled={busy} className="grid min-w-0 gap-4">
          <div className="expense-payment-fields grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
            <label className="grid min-w-0 gap-1.5 text-sm font-semibold">
              {t.incomeAmount}
              <Input ref={amountField} dir="ltr" inputMode="decimal" required placeholder="0.00" className="money min-h-12 font-normal"
                value={amount} aria-invalid={error === "amount"} onChange={event => { setAmount(event.target.value); setError(null); }} />
            </label>
            <ChoicePills<Currency> label={t.currency} name="currency" value={currency}
              onChange={value => { setCurrency(value); setError(null); }} choices={[
                { value: "USD", label: "$", accessibleLabel: t.currencyName.USD },
                { value: "LBP", label: "L.L.", accessibleLabel: t.currencyName.LBP },
              ]} />
          </div>
          <div className={currency === "LBP" ? "grid min-w-0 items-end gap-4 sm:grid-cols-2" : "grid min-w-0"}>
            {currency === "LBP" && <label className="grid min-w-0 gap-1.5 text-sm font-semibold">
              {t.incomeRate}
              <Input dir="ltr" inputMode="decimal" required maxLength={64} className="money font-normal"
                value={rate} aria-invalid={error === "rate"} onChange={event => { setRate(event.target.value); setError(null); }} />
            </label>}
            <label className="grid min-w-0 gap-1.5 text-sm font-semibold">
              {t.incomeDate}
              <Input type="date" dir="ltr" lang={displayLocale(lang)} required min="0001-01-01" max={today}
                className="date-control money min-w-0 font-normal" value={receivedOn}
                aria-invalid={error === "income-date"} onChange={event => { setReceivedOn(event.target.value); setError(null); }} />
            </label>
          </div>
          <label className="grid gap-1.5 text-sm font-semibold">
            {t.optionalNote}
            <Textarea dir="auto" rows={2} maxLength={incomeNoteMaxLength} value={note} className="expense-control resize-y rounded-2xl! font-normal"
              aria-invalid={error === "note"} onChange={event => { setNote(event.target.value); setError(null); }} />
          </label>
        </fieldset>
        {error != null && <p role="alert" className="text-sm text-destructive">{errorMessage(error, lang)}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" className="rounded-full" disabled={busy} onClick={onClose}>{t.cancel}</Button>
          <Button type="submit" className="flex-1 rounded-full" disabled={busy}>{busy ? t.saving : t.saveIncome}</Button>
        </div>
      </form>
    </div>
  </dialog>;
}
