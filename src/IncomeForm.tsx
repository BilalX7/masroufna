import { useEffect, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { dateToday, isCalendarDate } from "../shared/calendar.ts";
import type { Currency, Language } from "../shared/expenses.ts";
import { incomeNoteMaxLength, uncategorizedIncomeCategory, suggestedIncomeRate, type Income, type IncomeDetails, type IncomeInput } from "../shared/income.ts";
import { assignableCatalogCategories } from "../shared/categories.ts";
import { latinDigits, parseAmount, parseExchangeRate } from "../shared/money.ts";
import { api, failureCode } from "./api.ts";
import { CurrencyPills } from "./components/ChoicePills.tsx";
import { UsdEquivalentPreview } from "./components/Amount.tsx";
import { CategoryPicker } from "./components/CategoryPicker.tsx";
import { Button, Input, Textarea } from "./components/ui.tsx";
import { useModalDialog } from "./components/useModalDialog.ts";
import { copy, displayLocale, errorMessage, numberText } from "./copy.ts";
import { useWorkspaceCategories } from "./WorkspaceCategories.tsx";
import { useQuickCategoryCreation } from "./useQuickCategoryCreation.tsx";

export function IncomeForm({ lang, correction, onClose, onSaved }: {
  lang: Language; onClose: () => void; onSaved: (entry: Income) => void;
  correction?: { entry: IncomeDetails; onRefresh: () => void };
}) {
  const t = copy[lang];
  const { data, refresh } = useWorkspaceCategories();
  const entry = correction?.entry;
  const [amount, setAmount] = useState(entry?.originalAmount ?? "");
  const [currency, setCurrency] = useState<Currency>(entry?.currency ?? "USD");
  const [category, setCategory] = useState(entry?.category === uncategorizedIncomeCategory ? "" : entry?.category ?? "");
  const [rate, setRate] = useState(() => entry?.rate ?? numberText(suggestedIncomeRate));
  const [receivedOn, setReceivedOn] = useState(() => entry?.receivedOn ?? dateToday());
  const [note, setNote] = useState(entry?.note ?? "");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const activeForm = useRef(false);
  const amountField = useRef<HTMLInputElement>(null);
  const today = dateToday();
  const originalAmount = parseAmount(amount);
  const confirmedRate = currency === "LBP" ? parseExchangeRate(rate) : null;
  const stale = correction && (error === "conflict" || error === "not-found");
  const close = stale ? correction.onRefresh : onClose;
  const dialog = useModalDialog(() => { if (!busy && !quickCategory.creating) close(); });
  const quickCategory = useQuickCategoryCreation(lang, "income", id => { setCategory(id); setError(null); });

  useEffect(() => {
    activeForm.current = true;
    amountField.current?.focus();
    return () => { activeForm.current = false; };
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || stale) return;
    if (originalAmount === null) {
      setError("amount");
      return;
    }
    if (!assignableCatalogCategories(data, "income", entry?.category).some(choice => choice.id === category)) {
      setError("income-category");
      refresh();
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
      const saved = await (entry
        ? api.correctIncome(entry.id, { ...input, revision: entry.revision })
        : api.recordIncome(input));
      if (activeForm.current) onSaved(saved);
    } catch (failure) {
      if (activeForm.current) {
        const code = failureCode(failure);
        setError(code);
        if (code === "income-category") refresh();
        setBusy(false);
      }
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

  return <><dialog {...dialog} className="expense-dialog" aria-labelledby="income-form-title">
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
          {currency === "LBP" && originalAmount !== null && confirmedRate !== null && <UsdEquivalentPreview amount={originalAmount} rate={confirmedRate} lang={lang} />}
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
          <CategoryPicker lang={lang} type="income" value={category} retainedId={entry?.category} invalid={error === "income-category"} disabled={busy || Boolean(stale)} onCreate={quickCategory.open}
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
  </dialog>{quickCategory.dialog}</>;
}
