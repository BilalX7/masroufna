import { useEffect, useRef, useState } from "react";
import type { ExpenseDetails, Language } from "../../../shared/expenses.ts";
import type { IncomeDetails } from "../../../shared/income.ts";
import { failureCode } from "../../lib/api.ts";
import { copy, errorMessage } from "../../i18n/copy.ts";
import { ActionErrorDialog } from "../../components/ActionFeedback.tsx";
import { TransactionReview } from "./TransactionReview.tsx";
import { Button } from "../../components/ui.tsx";

export type CorrectionFailure = { type: "rejected" | "stale" | "uncertain"; code: unknown };

export function correctionFailure(code: unknown): CorrectionFailure {
  if (code === "conflict" || code === "not-found" || code === "voided") return { type: "stale", code };
  if (["amount", "currency", "rate", "category", "income-category", "payer", "payment-date", "income-date", "billing-months", "note", "request", "forbidden", "sign-in"].includes(String(code))) return { type: "rejected", code };
  return { type: "uncertain", code };
}

export function CorrectionSaveFeedback({ lang, kind, failure, revision, lookup, onDismiss, onReviewCurrent, onUseRevision }: {
  lang: Language; kind: "expense" | "income"; failure: CorrectionFailure; revision: number;
  lookup: (signal: AbortSignal) => Promise<ExpenseDetails | IncomeDetails>;
  onDismiss: (canRetry: boolean) => void; onReviewCurrent: () => void; onUseRevision: (record: ExpenseDetails | IncomeDetails) => void;
}) {
  const t = copy[lang];
  const [record, setRecord] = useState<ExpenseDetails | IncomeDetails | null | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [readError, setReadError] = useState<unknown>(null);
  const request = useRef<AbortController | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => { if (record !== undefined) heading.current?.focus(); }, [record]);
  const unchanged = record != null && record.revision === revision && !("voided" in record && record.voided);
  const canRetry = unchanged && failure.type !== "rejected";
  const retainDraft = record != null && !unchanged && !("voided" in record && record.voided);

  async function review() {
    if (loading) return;
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setReadError(null);
    try {
      const current = await lookup(controller.signal);
      if (!controller.signal.aborted) setRecord(current);
    } catch (error) {
      if (controller.signal.aborted) return;
      const code = failureCode(error);
      if (code === "not-found") setRecord(null);
      else setReadError(code);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  const message = failure.type === "uncertain" ? t.correctionUncertainDetail : failure.code === "conflict" ? t.currentRecordChanged :
    kind === "income" && failure.code === "not-found" ? t.incomeNotFound : kind === "income" && failure.code === "forbidden" ? t.incomeAccessDenied : errorMessage(failure.code, lang);
  return <ActionErrorDialog lang={lang} title={failure.type === "uncertain" ? t.correctionUncertain : t.correctionFailed}
    description={message} onDismiss={() => onDismiss(false)} actions={<>
      <Button variant={failure.type === "rejected" || canRetry ? "default" : "outline"} onClick={() => onDismiss(canRetry)}>{t.backToDraft}</Button>
      {failure.type !== "rejected" && record === undefined && <Button onClick={review} disabled={loading}>{loading ? t.loading : t.reviewCurrentRecord}</Button>}
      {retainDraft && record && <Button onClick={() => onUseRevision(record)}>{t.keepReviewedDraft}</Button>}
      {record !== undefined && !canRetry && <Button variant={retainDraft ? "outline" : "default"} onClick={onReviewCurrent}>{t.discardDraftAndView}</Button>}
    </>}>
    {readError !== null && <p role="alert" className="mt-3 text-sm text-destructive">{kind === "income" && readError === "forbidden" ? t.incomeAccessDenied : errorMessage(readError, lang)}</p>}
    {record !== undefined && <section className="mt-4 space-y-2 rounded-xl border border-border p-3 text-start">
      <h3 ref={heading} tabIndex={-1} className="font-semibold">{t.currentRecord}</h3>
      {record && <TransactionReview record={record} lang={lang} />}
      <p className="text-sm text-muted-foreground">{record === null ? t.currentRecordMissing : canRetry ? t.currentRecordUnchanged : t.currentRecordChanged}</p>
      {retainDraft && <p className="text-sm text-muted-foreground">{t.reviewDraftBeforeSaving}</p>}
    </section>}
  </ActionErrorDialog>;
}
