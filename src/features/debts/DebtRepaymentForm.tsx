import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { dateToday } from "../../../shared/calendar.ts";
import { exceedsDebtRepaymentLimit, validateDebtRepayment, type Debt, type DebtRepayment } from "../../../shared/debts.ts";
import type { Language } from "../../../shared/expenses.ts";

import { api, ApiError, failureCode } from "../../lib/api.ts";
import { copy, errorMessage } from "../../i18n/copy.ts";
import { DebtSaveFeedback, useDebtSave } from "./DebtSaveFeedback.tsx";
import { Amount } from "../../components/Amount.tsx";
import { useActionFeedback } from "../../components/ActionFeedback.tsx";
import { useModalDialog } from "../../components/useModalDialog.ts";
import { Button, Input } from "../../components/ui.tsx";

export function DebtRepaymentForm({ debt, currentRepayment, lang, onChanged, onSaved, onClose }: {
  debt: Debt; currentRepayment?: DebtRepayment; lang: Language; onChanged: (debt: Debt) => void;
  onSaved: (debt: Debt) => void; onClose: (refresh: boolean) => void;
}) {
  const t = copy[lang];
  const { showSuccess } = useActionFeedback();
  const [reviewedRepayment] = useState(currentRepayment);
  const [terms] = useState(() => ({ currency: debt.currency, direction: debt.direction }));
  const [amount, setAmount] = useState(reviewedRepayment?.amount ?? "");
  const title = reviewedRepayment ? t.editDebtRepayment : t.addDebtRepayment;
  const [repaidOn, setRepaidOn] = useState(() => reviewedRepayment?.repaidOn ?? dateToday());
  const [fieldError, setFieldError] = useState<string | null>(null);
  const amountError = fieldError === "amount" || fieldError === "debt-repayment-over-balance";
  const dateError = fieldError === "debt-repayment-date";
  const operation = useDebtSave({
    async submit(draft: { amount: string; repaidOn: string }, submissionId) {
      try {
        return reviewedRepayment
          ? await api.correctDebtRepayment(debt.id, reviewedRepayment.id, { ...draft, revision: reviewedRepayment.revision }, submissionId)
          : await api.recordDebtRepayment(debt.id, { ...draft, ...terms }, submissionId);
      } catch (error) {
        if (failureCode(error) === "debt-repayment-over-balance") {
          const current = await (reviewedRepayment ? api.reviewDebtCorrection(debt.id, submissionId) : api.reviewDebtRepayment(debt.id, submissionId)).catch(() => null);
          if (current) onChanged(current.debt);
        }
        throw error;
      }
    },
    async review(submissionId) {
      if (reviewedRepayment) {
        const current = await api.reviewDebtCorrection(debt.id, submissionId);
        if (current.saved) return current.debt;
        onChanged(current.debt);
        if (current.debt.repayments.find(entry => entry.id === reviewedRepayment.id)?.revision !== reviewedRepayment.revision) throw new ApiError("conflict");
        return null;
      }
      const current = await api.reviewDebtRepayment(debt.id, submissionId);
      if (current.repayment) return current.debt;
      if (current.debt.currency !== terms.currency || current.debt.direction !== terms.direction) throw new ApiError("conflict");
      onChanged(current.debt);
      return null;
    },
    onSaved(saved) {
      onSaved(saved);
      showSuccess({ title: reviewedRepayment ? t.debtRepaymentCorrected : t.debtRepaymentSaved, detail: <bdi>{saved.otherParty}</bdi> });
    },
    onClose,
    showFieldError(code) {
      if (code === "debt-repayment-over-balance") {
        setFieldError(code);
        return Boolean(reviewedRepayment);
      }
      if (code !== "amount" && code !== "debt-repayment-date") return false;
      setFieldError(code);
      return true;
    },
  });
  const { busy, failure, needsReview, close } = operation;
  const dialog = useModalDialog(() => { if (failure == null) close(); });

  function save(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (!operation.prepare()) return;
    const parsed = validateDebtRepayment({ amount, repaidOn });
    if (parsed.error !== undefined) {
      setFieldError(parsed.error);
      return;
    }
    if (exceedsDebtRepaymentLimit(parsed.value.amount, debt, currentRepayment)) {
      setFieldError("debt-repayment-over-balance");
      return;
    }
    setFieldError(null);
    void operation.save(parsed.value);
  }

  return <>
    <dialog {...dialog} className="expense-dialog" aria-labelledby="repayment-form-title">
      <div className="expense-dialog-body grid gap-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id="repayment-form-title" className="text-xl font-semibold">{title}</h2>
          <Button variant="ghost" className="expense-dialog-close" aria-label={t.close} disabled={busy} onClick={close}>
            <X size={17} strokeWidth={1.8} aria-hidden />
          </Button>
        </div>
        <dl className="grid gap-2 rounded-xl bg-sage-soft px-3 py-2 text-sm">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <dt>{terms.direction === "we-owe" ? t.debtRepaymentPaidTo : t.debtRepaymentReceivedFrom}</dt>
            <dd className="font-semibold [overflow-wrap:anywhere]"><bdi>{debt.otherParty}</bdi></dd>
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <dt>{t.debtRemaining}</dt>
            <dd><Amount value={debt.remainingBalance} currency={debt.currency} className="money font-semibold" /></dd>
          </div>
        </dl>
        <form className="grid gap-4" noValidate onSubmit={save}>
          <fieldset className="grid min-w-0 gap-4" disabled={busy || needsReview}>
            <label className="grid gap-1.5 text-sm font-semibold">
              <span>{t.debtRepaymentAmount} <bdi dir="ltr" className="money">({terms.currency})</bdi></span>
              <Input autoFocus dir="ltr" inputMode="decimal" required maxLength={64} className="money" value={amount}
                aria-label={`${t.debtRepaymentAmount} (${terms.currency})`} aria-invalid={amountError} aria-describedby={amountError ? "repayment-amount-error" : undefined}
                onChange={event => { setAmount(event.target.value); setFieldError(null); }} />
              {amountError && <span id="repayment-amount-error" role="alert" className="text-sm text-destructive">{errorMessage(fieldError, lang)}</span>}
            </label>
            <label className="grid gap-1.5 text-sm font-semibold">{t.debtRepaymentDate}
              <Input type="date" dir="ltr" className="money" required max={dateToday()} value={repaidOn}
                aria-label={t.debtRepaymentDate} aria-invalid={dateError} aria-describedby={dateError ? "repayment-date-error" : undefined}
                onChange={event => { setRepaidOn(event.target.value); setFieldError(null); }} />
              {dateError && <span id="repayment-date-error" role="alert" className="text-sm text-destructive">{errorMessage(fieldError, lang)}</span>}
            </label>
          </fieldset>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" type="button" disabled={busy} onClick={close}>{t.cancel}</Button>
            <Button type="submit" className="flex-1 rounded-full motion-safe:transition-transform motion-safe:active:scale-95" disabled={busy}>{busy ? t.saving : needsReview ? t.reviewRecords : reviewedRepayment ? t.saveCorrection : t.addDebtRepayment}</Button>
          </div>
        </form>
      </div>
    </dialog>
    <DebtSaveFeedback lang={lang} kind={reviewedRepayment ? "correction" : "repayment"} operation={operation} retry={() => save()} onViewLatest={reviewedRepayment ? close : undefined} />
  </>;
}
