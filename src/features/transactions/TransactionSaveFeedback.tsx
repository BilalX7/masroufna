import { useEffect, useRef, useState } from "react";
import type { Expense, Language } from "../../../shared/expenses.ts";
import { api, failureCode, invalidateWalletOverview } from "../../lib/api.ts";
import type { Income } from "../../../shared/income.ts";
import { copy, errorMessage, readableDate } from "../../i18n/copy.ts";
import { ActionErrorDialog } from "../../components/ActionFeedback.tsx";
import { TransactionReview, transactionDate } from "./TransactionReview.tsx";
import { Button } from "../../components/ui.tsx";

export type RecordSaveFailure = { type: "rejected"; code: unknown } | { type: "uncertain"; date: string; submissionId: string; used: boolean };

export function ExpenseSaveFeedback({ lang, failure, onDismiss, onSaved }: {
  lang: Language; failure: RecordSaveFailure; onDismiss: (reviewed: boolean) => void; onSaved: (expense: Expense) => void;
}) {
  return <RecordSaveFeedback<Expense> lang={lang} kind="expense" failure={failure} onDismiss={onDismiss} onSaved={onSaved}
    lookup={api.lookupExpenseSubmission} list={async (month, signal) => (await api.reviewMonth(month, signal)).expenses} />;
}

export function IncomeSaveFeedback({ lang, failure, onDismiss, onSaved }: {
  lang: Language; failure: RecordSaveFailure; onDismiss: (reviewed: boolean) => void; onSaved: (income: Income) => void;
}) {
  return <RecordSaveFeedback<Income> lang={lang} kind="income" failure={failure} onDismiss={onDismiss} onSaved={onSaved} lookup={api.lookupIncomeSubmission} list={api.incomeMonth} />;
}

function RecordSaveFeedback<T extends Expense | Income>({ lang, kind, failure, onDismiss, onSaved, lookup, list }: {
  lang: Language; kind: "expense" | "income"; failure: RecordSaveFailure; onDismiss: (reviewed: boolean) => void; onSaved: (record: T) => void;
  lookup: (submissionId: string, signal: AbortSignal) => Promise<T>; list: (month: string, signal: AbortSignal) => Promise<T[]>;
}) {
  const t = copy[lang];
  const income = kind === "income";
  const [records, setRecords] = useState<T[] | null>(null);
  const [confirmed, setConfirmed] = useState<T | null>(null);
  const [loading, setLoading] = useState(false);
  const [reviewError, setReviewError] = useState<unknown>(null);
  const request = useRef<AbortController | null>(null);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => { if (records !== null) reviewHeading.current?.focus(); }, [records]);

  async function review() {
    if (failure.type !== "uncertain" || loading) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setReviewError(null);
    try {
      try {
        const saved = await lookup(failure.submissionId, controller.signal);
        if (!controller.signal.aborted) {
          setConfirmed(saved);
          setRecords([saved]);
          const wallet = "payment" in saved ? saved.payment.wallet : saved.wallet;
          if (wallet && !wallet.includedInOpeningBalance) invalidateWalletOverview();
        }
        return;
      } catch (error) {
        if (failureCode(error) !== "not-found") throw error;
      }
      const month = await list(failure.date.slice(0, 7), controller.signal);
      if (!controller.signal.aborted) setRecords(month.filter(record => transactionDate(record) === failure.date));
    } catch (error) {
      if (!controller.signal.aborted) setReviewError(failureCode(error));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  const title = confirmed ? (income ? t.incomeFound : t.expenseFound) : failure.type === "uncertain" ? (income ? t.incomeSaveUncertain : t.expenseSaveUncertain) : (income ? t.incomeSaveFailed : t.expenseSaveFailed);
  const description = confirmed ? (income ? t.incomeReviewConfirmed : t.expenseReviewConfirmed) : failure.type === "uncertain" ?
    (failure.used ? (income ? t.incomeSubmissionUsed : t.expenseSubmissionUsed) : (income ? t.incomeSaveUncertainDetail : t.expenseSaveUncertainDetail)) :
    failure.code === "conflict" ? (income ? t.incomeEntryConflict : t.expenseEntryConflict) : income && failure.code === "forbidden" ? t.incomeAccessDenied : errorMessage(failure.code, lang);
  const reviewTitle = income ? t.reviewIncomeRecords : t.reviewExpenseRecords;
  return <ActionErrorDialog lang={lang} resolved={confirmed !== null} title={title} description={description} onDismiss={() => onDismiss(false)}
    actions={<>
      <Button variant={confirmed || (records === null && failure.type === "uncertain") ? "outline" : "default"} onClick={() => onDismiss(records !== null && !confirmed && failure.type === "uncertain" && !failure.used)}>{t.backToDraft}</Button>
      {confirmed && <Button onClick={() => onSaved(confirmed)}>{income ? t.viewSavedIncome : t.viewSavedExpense}</Button>}
      {failure.type === "uncertain" && records === null && <Button disabled={loading} onClick={review}>{loading ? t.loading : t.reviewRecords}</Button>}
    </>}>
    {reviewError !== null && <p role="alert" className="mt-3 text-sm text-destructive">{income && reviewError === "forbidden" ? t.incomeAccessDenied : errorMessage(reviewError, lang)}</p>}
    {failure.type === "uncertain" && records !== null && <section className="mt-4 rounded-xl border border-border p-3 text-start" aria-label={reviewTitle}>
      <h3 ref={reviewHeading} tabIndex={-1} className="text-sm font-semibold">{reviewTitle}</h3>
      <p className="mt-1 text-sm"><bdi dir="ltr" className="money">{readableDate(confirmed ? transactionDate(confirmed) : failure.date, lang)}</bdi></p>
      {records.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">{income ? t.reviewIncomeRecordsEmpty : t.reviewExpenseRecordsEmpty}</p> :
        <ul className="mt-2 max-h-48 divide-y divide-border overflow-y-auto">
          {records.map(record => <li key={record.id} className="py-2"><TransactionReview record={record} lang={lang} /></li>)}
        </ul>}
      {!confirmed && <p className="mt-2 text-sm text-muted-foreground">{income ? t.reviewIncomeRecordsHelp : t.reviewExpenseRecordsHelp}</p>}
    </section>}
  </ActionErrorDialog>;
}
