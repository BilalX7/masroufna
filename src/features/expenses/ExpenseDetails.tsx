import { useEffect, useRef, useState } from "react";
import { Pencil } from "lucide-react";
import type { Expense, ExpenseDetails as ExpenseDetailsData, Language, Parent } from "../../../shared/expenses.ts";
import { Amount } from "../../components/Amount.tsx";
import { Button } from "../../components/ui.tsx";
import { copy, errorMessage, parentName, readableDate, readableDateTime } from "../../i18n/copy.ts";
import { api, failureCode } from "../../lib/api.ts";
import { CategoryLabel } from "../categories/CategoryMark.tsx";
import { useWorkspaceCategories } from "../categories/WorkspaceCategories.tsx";
import { CorrectionHistory } from "../transactions/CorrectionHistory.tsx";
import { DeleteExpenseAction } from "./DeleteExpenseAction.tsx";
import { ExpenseForm } from "./ExpenseForm.tsx";

function useExpenseDetails(id: string) {
  const { refresh: refreshCatalog } = useWorkspaceCategories();
  const [entry, setEntry] = useState<ExpenseDetailsData | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    refreshCatalog();
    api.lookup(id).then(value => { if (live) setEntry(value); }, failure => { if (live) setError(failureCode(failure)); });
    return () => { live = false; };
  }, [id, attempt, refreshCatalog]);
  function refresh() {
    setEntry(null);
    setError(null);
    setAttempt(previous => previous + 1);
  }
  return { entry, error, refresh };
}

export function EditExpense({ id, lang, parent, parents, onSaved, onBack, onReviewCurrent, isOwner }: {
  id: string; lang: Language; parent: Parent; parents: Parent[]; isOwner: boolean;
  onSaved: (expense: Expense) => void; onBack: () => void; onReviewCurrent: () => void;
}) {
  const t = copy[lang];
  const { entry, error } = useExpenseDetails(id);
  if (entry && !entry.voided) return <ExpenseForm lang={lang} parent={parent} parents={parents} isOwner={isOwner} expense={entry} onSaved={onSaved} onBack={onBack} onReviewCurrent={onReviewCurrent} />;
  const failure = entry?.voided ? "voided" : error;
  return <div className="page-card grid gap-3 p-5">
    {failure != null ? <p role="alert">{errorMessage(failure, lang)}</p> : <p role="status">{t.loading}</p>}
    <Button variant="outline" className="justify-self-start" onClick={onBack}>{t.cancel}</Button>
  </div>;
}

export function ExpenseDetails({ id, lang, writeActions }: {
  id: string; lang: Language; writeActions?: { onEdit: () => void; onDeleted: () => void };
}) {
  const t = copy[lang];
  const { entry, error, refresh } = useExpenseDetails(id);
  const voidedHeading = useRef<HTMLHeadingElement>(null);
  const isVoided = !!entry?.voided;
  useEffect(() => {
    if (isVoided) voidedHeading.current?.focus();
  }, [isVoided]);
  if (error != null) return <p role="alert">{errorMessage(error, lang)}</p>;
  if (!entry) return <p role="status">{t.loading}</p>;
  const { payment, note, voided } = entry;
  const fields = [
    { label: t.category, value: <CategoryLabel category={entry.category} lang={lang} /> },
    { label: t.date, value: readableDate(payment.paidOn, lang) },
    { label: t.payer, value: parentName(payment.payer, lang) },
    { label: t.recorder, value: parentName(entry.recorder, lang) },
    { label: t.wallet, value: <><bdi>{payment.wallet?.name ?? t.walletUnlinkedExpense}</bdi>{payment.wallet?.includedInOpeningBalance && <span> · {t.walletHistorical}</span>}</> },
  ];
  return <section className="page-card p-5 sm:p-7" aria-labelledby="details-title">
    <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
      <h1 id="details-title" className="text-3xl font-bold">{t.details}</h1>
      {writeActions && <div className="flex flex-wrap gap-2">
        {!voided && <Button variant="outline" onClick={writeActions.onEdit}><Pencil size={16} aria-hidden />{t.editExpense}</Button>}
        <DeleteExpenseAction expense={entry} lang={lang} onDeleted={writeActions.onDeleted} onRefresh={refresh} />
      </div>}
    </div>
    {voided && <section aria-labelledby="voided-title" className="mb-4 rounded-xl border border-destructive/30 bg-destructive-surface px-4 py-3">
      <h2 ref={voidedHeading} id="voided-title" tabIndex={-1} className="font-bold text-destructive">{t.voidedExpense}</h2>
      <dl className="mt-2 grid gap-1 text-sm">
        <div className="flex flex-wrap justify-between gap-x-3"><dt className="font-semibold">{t.voidedBy}</dt><dd>{parentName(voided.voidedBy, lang)}</dd></div>
        <div className="flex flex-wrap justify-between gap-x-3"><dt className="font-semibold">{t.voidedAt}</dt><dd><time dateTime={voided.voidedAt}>{readableDateTime(voided.voidedAt, lang)}</time></dd></div>
        <div className="mt-1 border-t border-destructive/20 pt-2"><dt className="font-semibold">{t.voidReason}</dt><dd dir="auto" className="whitespace-pre-wrap [overflow-wrap:anywhere]">{voided.reason}</dd></div>
      </dl>
    </section>}
    <dl className="money-entry grid gap-3">
      <div><dt className="text-sm font-semibold">{t.original}</dt><dd className="font-bold"><Amount value={payment.originalAmount} currency={payment.currency} className={payment.originalAmount.length > 11 ? "text-base" : "text-3xl"} /></dd></div>
      {payment.currency === "LBP" &&
        <div><dt className="text-sm">{t.usdEquivalent}</dt><dd><Amount value={payment.usdEquivalent} currency="USD" minimumFractionDigits={2} className="font-semibold" /></dd></div>
      }
    </dl>
    <dl className="mt-4 grid divide-y divide-border">
      {fields.map(field => <div key={field.label} className="flex justify-between gap-4 py-3"><dt className="text-sm text-muted-foreground">{field.label}</dt><dd className="text-end font-semibold">{field.value}</dd></div>)}
      {note && <div className="grid gap-1 py-3">
        <dt className="text-sm text-muted-foreground">{t.note}</dt>
        <dd dir="auto" className="whitespace-pre-wrap [overflow-wrap:anywhere]">{note}</dd>
      </div>}
    </dl>
    <CorrectionHistory corrections={entry.corrections} lang={lang} />
  </section>;
}
