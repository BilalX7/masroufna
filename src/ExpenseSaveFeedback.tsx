import { useEffect, useRef, useState } from "react";
import type { Expense, Language } from "../shared/expenses.ts";
import { api, failureCode } from "./api.ts";
import { copy, errorMessage, parentName, readableDate } from "./copy.ts";
import { ActionErrorDialog } from "./components/ActionFeedback.tsx";
import { Amount } from "./components/Amount.tsx";
import { CategoryLabel } from "./components/CategoryMark.tsx";
import { Button } from "./components/ui.tsx";

export type ExpenseSaveFailure = { type: "rejected"; code: unknown } | { type: "uncertain"; paidOn: string; submissionId: string; used: boolean };

export function ExpenseSaveFeedback({ lang, failure, onDismiss, onSaved }: {
  lang: Language; failure: ExpenseSaveFailure; onDismiss: (reviewed: boolean) => void; onSaved: (expense: Expense) => void;
}) {
  const t = copy[lang];
  const [records, setRecords] = useState<Expense[] | null>(null);
  const [confirmed, setConfirmed] = useState<Expense | null>(null);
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
        const saved = await api.lookupExpenseSubmission(failure.submissionId, controller.signal);
        if (!controller.signal.aborted) { setConfirmed(saved); setRecords([saved]); }
        return;
      } catch (error) {
        if (failureCode(error) !== "not-found") throw error;
      }
      const month = await api.reviewMonth(failure.paidOn.slice(0, 7), controller.signal);
      if (!controller.signal.aborted) setRecords(month.expenses.filter(expense => expense.payment.paidOn === failure.paidOn));
    } catch (error) {
      if (!controller.signal.aborted) setReviewError(failureCode(error));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  return <ActionErrorDialog lang={lang} resolved={confirmed !== null} title={confirmed ? t.expenseFound : failure.type === "uncertain" ? t.expenseSaveUncertain : t.expenseSaveFailed}
    description={confirmed ? t.expenseReviewConfirmed : failure.type === "uncertain" ? failure.used ? t.expenseSubmissionUsed : t.expenseSaveUncertainDetail : failure.code === "conflict" ? t.expenseEntryConflict : errorMessage(failure.code, lang)} onDismiss={() => onDismiss(false)}
    actions={<>
      <Button variant={confirmed || (records === null && failure.type === "uncertain") ? "outline" : "default"} onClick={() => onDismiss(records !== null && !confirmed && failure.type === "uncertain" && !failure.used)}>{t.backToDraft}</Button>
      {confirmed && <Button onClick={() => onSaved(confirmed)}>{t.viewSavedExpense}</Button>}
      {failure.type === "uncertain" && records === null && <Button disabled={loading} onClick={review}>{loading ? t.loading : t.reviewRecords}</Button>}
    </>}>
    {reviewError !== null && <p role="alert" className="mt-3 text-sm text-destructive">{errorMessage(reviewError, lang)}</p>}
    {failure.type === "uncertain" && records !== null && <section className="mt-4 rounded-xl border border-border p-3 text-start" aria-label={t.reviewExpenseRecords}>
      <h3 ref={reviewHeading} tabIndex={-1} className="text-sm font-semibold">{t.reviewExpenseRecords}</h3>
      <p className="mt-1 text-sm"><bdi dir="ltr" className="money">{readableDate(confirmed?.payment.paidOn ?? failure.paidOn, lang)}</bdi></p>
      {records.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">{t.reviewExpenseRecordsEmpty}</p> :
        <ul className="mt-2 max-h-48 divide-y divide-border overflow-y-auto">
          {records.map(expense => <li key={expense.id} className="space-y-1 py-2 text-sm">
            <div className="flex flex-wrap justify-between gap-2 font-semibold"><CategoryLabel category={expense.category} lang={lang} /><Amount className="money" value={expense.payment.originalAmount} currency={expense.payment.currency} /></div>
            <p className="text-muted-foreground"><bdi>{parentName(expense.payment.payer, lang)}</bdi></p>
            {expense.note && <p dir="auto" className="[overflow-wrap:anywhere]">{expense.note}</p>}
          </li>)}
        </ul>}
      {!confirmed && <p className="mt-2 text-sm text-muted-foreground">{t.reviewExpenseRecordsHelp}</p>}
    </section>}
  </ActionErrorDialog>;
}
