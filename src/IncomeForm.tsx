import { useEffect, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { dateToday, isCalendarDate } from "../shared/calendar.ts";
import type { Language } from "../shared/expenses.ts";
import { incomeNoteMaxLength, type Income } from "../shared/income.ts";
import { parseAmount } from "../shared/money.ts";
import { api, failureCode } from "./api.ts";
import { Button, Input, Textarea } from "./components/ui.tsx";
import { copy, displayLocale, errorMessage } from "./copy.ts";

export function IncomeForm({ lang, onClose, onSaved }: {
  lang: Language; onClose: () => void; onSaved: (entry: Income) => void;
}) {
  const t = copy[lang];
  const [amount, setAmount] = useState("");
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
    if (!isCalendarDate(receivedOn) || receivedOn > dateToday()) {
      setError("income-date");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      onSaved(await api.recordIncome({ amount: originalAmount, currency: "USD", receivedOn, note }));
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
          <label className="grid gap-1.5 text-sm font-semibold">
            {t.incomeAmount}
            <span dir="ltr" className="relative block">
              <Input ref={amountField} dir="ltr" inputMode="decimal" required placeholder="0.00" className="money min-h-12 pe-17 font-normal"
                value={amount} aria-invalid={error === "amount"} onChange={event => { setAmount(event.target.value); setError(null); }} />
              <span dir="ltr" className="money pointer-events-none absolute end-1.5 top-1/2 -translate-y-1/2 rounded-full bg-primary-soft px-2.5 py-1 text-primary">USD</span>
            </span>
          </label>
          <label className="grid gap-1.5 text-sm font-semibold">
            {t.incomeDate}
            <Input type="date" dir="ltr" lang={displayLocale(lang)} required min="0001-01-01" max={today}
              className="date-control money min-w-0 font-normal" value={receivedOn}
              aria-invalid={error === "income-date"} onChange={event => { setReceivedOn(event.target.value); setError(null); }} />
          </label>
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
