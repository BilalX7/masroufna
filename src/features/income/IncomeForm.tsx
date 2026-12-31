import { useEffect, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { dateToday, isCalendarDate } from "../../../shared/calendar.ts";
import type { Currency, Language } from "../../../shared/expenses.ts";
import { incomeNoteMaxLength, uncategorizedIncomeCategory, type Income, type IncomeDetails, type IncomeInput, type IncomeMutation } from "../../../shared/income.ts";
import { assignableCatalogCategories } from "../../../shared/categories.ts";
import { latinDigits, parseAmount, parseExchangeRate } from "../../../shared/money.ts";
import { api, balanceWarning, failureCode } from "../../lib/api.ts";
import type { ProjectedWalletBalance } from "../../../shared/wallets.ts";
import { useWalletAssignment } from "../wallets/WalletSelection.tsx";
import { WalletBalanceReview } from "../wallets/WalletBalanceReview.tsx";
import { CurrencyPills } from "../../components/ChoicePills.tsx";
import { Amount, UsdEquivalentPreview } from "../../components/Amount.tsx";
import { categoryName } from "../categories/CategoryMark.tsx";
import { useActionFeedback } from "../../components/ActionFeedback.tsx";
import { IncomeSaveFeedback, type RecordSaveFailure } from "../transactions/TransactionSaveFeedback.tsx";
import { CorrectionSaveFeedback, correctionFailure, type CorrectionFailure } from "../transactions/CorrectionSaveFeedback.tsx";
import { CategoryPicker } from "../categories/CategoryPicker.tsx";
import { Button, Input, Textarea } from "../../components/ui.tsx";
import { useModalDialog } from "../../components/useModalDialog.ts";
import { copy, displayLocale, errorMessage } from "../../i18n/copy.ts";
import { useWorkspaceCategories } from "../categories/WorkspaceCategories.tsx";
import { useTransactionRate } from "../exchange-rate/useWorkspaceExchangeRate.ts";
import { ReferenceRateStatus } from "../exchange-rate/ReferenceRateStatus.tsx";
import { useQuickCategoryCreation } from "../categories/useQuickCategoryCreation.tsx";

export function IncomeForm({ lang, correction, isOwner, onClose, onSaved }: {
  lang: Language; isOwner: boolean; onClose: () => void; onSaved: (entry: Income) => void;
  correction?: { entry: IncomeDetails; onRefresh: () => void };
}) {
  const t = copy[lang];
  const { data, refresh } = useWorkspaceCategories();
  const [entry, setReviewedEntry] = useState(correction?.entry);
  const [amount, setAmount] = useState(entry?.originalAmount ?? "");
  const originalAmount = parseAmount(amount);
  const [currency, setCurrency] = useState<Currency>(entry?.currency ?? "USD");
  const [category, setCategory] = useState(entry?.category === uncategorizedIncomeCategory ? "" : entry?.category ?? "");
  const entryRate = useTransactionRate(correction?.entry.rate);
  const [receivedOn, setReceivedOn] = useState(() => entry?.receivedOn ?? dateToday());
  const [note, setNote] = useState(entry?.note ?? "");
  const [error, setError] = useState<unknown>(null);
  const [warning, setWarning] = useState<{ input: IncomeInput; balances: ProjectedWalletBalance[] } | null>(null);
  const wallet = useWalletAssignment({ lang, currency, effectiveDate: receivedOn, signedAmount: originalAmount, isOwner, error, clearError: () => setError(null),
    current: entry && { currency: entry.currency, effectiveDate: entry.receivedOn, wallet: entry.wallet, signedAmount: entry.originalAmount } });
  const [saveFailure, setSaveFailure] = useState<RecordSaveFailure | null>(null);
  const [unconfirmed, setUnconfirmed] = useState<Extract<RecordSaveFailure, { type: "uncertain" }> | null>(null);
  const [correctionError, setCorrectionError] = useState<CorrectionFailure | null>(null);
  const [blockedCorrection, setBlockedCorrection] = useState<CorrectionFailure | null>(null);
  const { showSuccess } = useActionFeedback();
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const submissionId = useRef<string | undefined>(undefined);
  const submitButton = useRef<HTMLButtonElement>(null);
  const activeForm = useRef(false);
  const amountField = useRef<HTMLInputElement>(null);
  const today = dateToday();
  const confirmedRate = currency === "LBP" ? parseExchangeRate(entryRate.value) : null;
  const close = correction && (blockedCorrection || entry?.revision !== correction.entry.revision) ? correction.onRefresh : onClose;
  const dialog = useModalDialog(() => { if (!submitting.current && !quickCategory.creating && !wallet.creating && !warning && !saveFailure && !correctionError) close(); });
  const quickCategory = useQuickCategoryCreation(lang, "income", id => { setCategory(id); setError(null); });

  useEffect(() => {
    activeForm.current = true;
    amountField.current?.focus();
    return () => { activeForm.current = false; };
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    if (blockedCorrection) { setCorrectionError(blockedCorrection); return; }
    if (unconfirmed) { setSaveFailure(unconfirmed); return; }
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
    if (wallet.validationError) { setError(wallet.validationError); return; }
    await submit({ ...input, ...wallet.assignment });
  }

  async function submit(input: IncomeInput, confirmedBalances?: ProjectedWalletBalance[]) {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError(null);
    try {
      const saved = await (entry
        ? api.correctIncome(entry.id, { ...input, revision: entry.revision, confirmedBalances })
        : api.recordIncome(input, submissionId.current ??= crypto.randomUUID()));
      if (activeForm.current) finishSave(saved);
    } catch (failure) {
      if (activeForm.current) {
        const code = failureCode(failure);
        const balances = balanceWarning(failure);
        if (balances) { setWarning({ input, balances }); return; }
        setWarning(null);
        if (["wallet-required", "wallet-unavailable", "wallet-opening-inclusion", "wallet-tracking-inactive"].includes(String(code))) {
          setError(code);
          wallet.refresh();
          return;
        }
        if (entry) {
          const failure = correctionFailure(code);
          setError(code);
          if (!["amount", "currency", "rate", "income-category", "income-date", "note"].includes(String(code))) setCorrectionError(failure);
          if (failure.type !== "rejected") setBlockedCorrection(failure);
        } else if (["amount", "currency", "rate", "income-category", "income-date", "note", "request", "forbidden", "sign-in", "conflict"].includes(String(code))) {
          setError(code);
          if (!["amount", "currency", "rate", "income-category", "income-date", "note"].includes(String(code))) setSaveFailure({ type: "rejected", code });
        } else {
          const failure: Extract<RecordSaveFailure, { type: "uncertain" }> = { type: "uncertain", date: receivedOn, submissionId: submissionId.current!, used: code === "income-submission-used" };
          setUnconfirmed(failure);
          setSaveFailure(failure);
        }
        if (code === "income-category") refresh();
      }
    } finally {
      submitting.current = false;
      if (activeForm.current) setBusy(false);
    }
  }

  function finishSave(saved: IncomeMutation) {
    if (!saved?.id || !saved.originalAmount || !saved.currency) throw new Error("Unconfirmed Income response");
    const savedCategory = data?.categories.find(choice => choice.id === saved.category) ?? saved.category;
    showSuccess({ title: entry ? t.incomeCorrected : t.incomeAdded, detail: <><bdi>{categoryName(savedCategory, lang)}</bdi> · <Amount className="money" value={saved.originalAmount} currency={saved.currency} />
      {saved.restoredWallets?.length && <p>{t.walletRestored} · <bdi>{saved.restoredWallets.join(", ")}</bdi></p>}</> });
    dialog.ref.current?.close();
    onSaved(saved);
  }

  const fieldError = (code: string) => error === code && <span role="alert" className="text-sm text-destructive">{errorMessage(code, lang)}</span>;
  const restoreFocus = () => requestAnimationFrame(() => submitButton.current?.focus());

  function changeCurrency(value: Currency) {
    if (entry) {
      setAmount("");
      if (value === "LBP") entryRate.setValue(entry.rate);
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
        <fieldset disabled={busy} className="grid min-w-0 gap-4">
          <div className="stack-narrow grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
            <label className="grid min-w-0 gap-1.5 text-sm font-semibold">
              {t.incomeAmount}
              <Input ref={amountField} dir="ltr" inputMode="decimal" required placeholder="0.00" className="money min-h-12 font-normal"
                value={amount} aria-invalid={error === "amount"} onChange={event => { setAmount(latinDigits(event.target.value)); setError(null); }} />{fieldError("amount")}
            </label>
            <div><CurrencyPills lang={lang} value={currency} onChange={changeCurrency} invalid={error === "currency"} />{fieldError("currency")}</div>
          </div>
          {currency === "LBP" && originalAmount !== null && confirmedRate !== null && <UsdEquivalentPreview amount={originalAmount} rate={confirmedRate} lang={lang} />}
          <div className={currency === "LBP" ? "field-grid stack-narrow items-end" : "grid min-w-0"}>
            {currency === "LBP" && <div className="grid min-w-0 gap-1.5"><label className="grid min-w-0 gap-1.5 text-sm font-semibold">
              {t.incomeRate}
              <Input dir="ltr" inputMode="decimal" required maxLength={64} className="money font-normal"
                value={entryRate.value} aria-invalid={error === "rate"} onChange={event => { entryRate.setValue(latinDigits(event.target.value)); setError(null); }} />{fieldError("rate")}
            </label><ReferenceRateStatus lang={lang} reference={entryRate.reference} /></div>}
            <label className="grid min-w-0 gap-1.5 text-sm font-semibold">
              {t.incomeDate}
              <Input type="date" dir="ltr" lang={displayLocale(lang)} required min="0001-01-01" max={today}
                className="date-control money min-w-0 font-normal" value={receivedOn}
                aria-invalid={error === "income-date"} onChange={event => { setReceivedOn(event.target.value); setError(null); }} />{fieldError("income-date")}
            </label>
          </div>
          {wallet.control}
          <div><CategoryPicker lang={lang} type="income" value={category} retainedId={entry?.category} invalid={error === "income-category"} disabled={busy} onCreate={quickCategory.open}
            onChange={value => { setCategory(value); setError(null); }} />{fieldError("income-category")}</div>
          <label className="grid gap-1.5 text-sm font-semibold">
            {t.optionalNote}
            <Textarea dir="auto" rows={2} maxLength={incomeNoteMaxLength} value={note} className="expense-control resize-y rounded-2xl! font-normal"
              aria-invalid={error === "note"} onChange={event => { setNote(event.target.value); setError(null); }} />{fieldError("note")}
          </label>
        </fieldset>
        <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" className="rounded-full" disabled={busy} onClick={close}>{t.cancel}</Button>
            <Button ref={submitButton} type="submit" className="flex-1 rounded-full motion-safe:transition-transform motion-safe:active:scale-95" disabled={busy || wallet.loading}>
              {busy ? t.saving : unconfirmed || blockedCorrection ? t.reviewRecords : entry ? t.saveCorrection : t.saveIncome}
            </Button>
        </div>
      </form>
    </div>
  </dialog>{quickCategory.dialog}{wallet.managementDialog}{warning && <WalletBalanceReview lang={lang} balances={warning.balances} busy={busy}
    onCancel={() => { setWarning(null); restoreFocus(); }} onConfirm={() => void submit(warning.input, warning.balances)} />}{saveFailure && <IncomeSaveFeedback lang={lang} failure={saveFailure} onSaved={finishSave} onDismiss={reviewed => {
    if (reviewed) setUnconfirmed(null);
    setSaveFailure(null);
    restoreFocus();
  }} />}{correctionError && correction && entry && <CorrectionSaveFeedback lang={lang} failure={correctionError} kind="income" revision={entry.revision}
    lookup={signal => api.incomeDetails(entry.id, signal)} onReviewCurrent={correction.onRefresh} onUseRevision={record => {
      if ("payment" in record) return;
      setReviewedEntry(record);
      setBlockedCorrection(null);
      setCorrectionError(null);
      setError(null);
      restoreFocus();
    }} onDismiss={reviewed => {
      if (reviewed) setBlockedCorrection(null);
      setCorrectionError(null);
      restoreFocus();
    }} />}</>;
}
