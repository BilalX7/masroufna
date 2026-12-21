import { useEffect, useRef, useState } from "react";
import type { Expense, Language } from "../shared/expenses.ts";
import { api, failureCode } from "./api.ts";
import { copy, errorMessage, parentName, readableDate } from "./copy.ts";
import { ActionErrorDialog } from "./components/ActionFeedback.tsx";
import { Amount } from "./components/Amount.tsx";
import { CategoryLabel } from "./components/CategoryMark.tsx";
import { Button } from "./components/ui.tsx";

export type ExpenseSaveFailure = { type: "rejected"; code: unknown } | { type: "uncertain"; paidOn: string };

export function ExpenseSaveFeedback({ lang, failure, onDismiss }: {
  lang: Language; failure: ExpenseSaveFailure; onDismiss: (reviewed: boolean) => void;
}) {
  const t = copy[lang];
  const [records, setRecords] = useState<Expense[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [reviewError, setReviewError] = useState<unknown>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  async function review() {
    if (failure.type !== "uncertain" || loading) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setReviewError(null);
    try {
      const month = await api.reviewMonth(failure.paidOn.slice(0, 7), controller.signal);
      if (!controller.signal.aborted) setRecords(month.expenses.filter(expense => expense.payment.paidOn === failure.paidOn));
    } catch (error) {
      if (!controller.signal.aborted) setReviewError(failureCode(error));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  return <ActionErrorDialog lang={lang} title={failure.type === "uncertain" ? t.expenseSaveUncertain : t.expenseSaveFailed}
    description={failure.type === "uncertain" ? t.expenseSaveUncertainDetail : errorMessage(failure.code, lang)} onDismiss={() => onDismiss(false)}
    actions={<>
      <Button variant={records === null && failure.type === "uncertain" ? "outline" : "default"} onClick={() => onDismiss(records !== null)}>{t.backToDraft}</Button>
      {failure.type === "uncertain" && records === null && <Button disabled={loading} onClick={review}>{loading ? t.loading : t.reviewRecords}</Button>}
    </>}>
    {reviewError !== null && <p role="alert" className="mt-3 text-sm text-destructive">{errorMessage(reviewError, lang)}</p>}
    {failure.type === "uncertain" && records !== null && <section className="mt-4 rounded-xl border border-border p-3 text-start" aria-label={t.reviewExpenseRecords}>
      <h3 className="text-sm font-semibold">{t.reviewExpenseRecords}</h3>
      <p className="mt-1 text-sm"><bdi dir="ltr" className="money">{readableDate(failure.paidOn, lang)}</bdi></p>
      {records.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">{t.reviewExpenseRecordsEmpty}</p> :
        <ul className="mt-2 max-h-48 divide-y divide-border overflow-y-auto">
          {records.map(expense => <li key={expense.id} className="space-y-1 py-2 text-sm">
            <div className="flex flex-wrap justify-between gap-2 font-semibold"><CategoryLabel category={expense.category} lang={lang} /><Amount value={expense.payment.originalAmount} currency={expense.payment.currency} /></div>
            <p className="text-muted-foreground"><bdi>{parentName(expense.payment.payer, lang)}</bdi></p>
            {expense.note && <p dir="auto" className="[overflow-wrap:anywhere]">{expense.note}</p>}
          </li>)}
        </ul>}
      <p className="mt-2 text-sm text-muted-foreground">{t.reviewExpenseRecordsHelp}</p>
    </section>}
  </ActionErrorDialog>;
}
