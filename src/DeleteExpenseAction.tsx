import { categories, type Expense, type Language } from "../shared/expenses.ts";
import { api } from "./api.ts";
import { Amount } from "./components/Amount.tsx";
import { copy, readableDate } from "./copy.ts";
import { DeleteRecordAction } from "./DeleteRecordAction.tsx";

export function DeleteExpenseAction({ expense, lang, iconOnly = false, onDeleted, onRefresh }: {
  expense: Expense; lang: Language; iconOnly?: boolean; onDeleted: () => void; onRefresh: () => void;
}) {
  const t = copy[lang];
  const { payment } = expense;
  return <DeleteRecordAction lang={lang} iconOnly={iconOnly}
    labels={{ action: t.deleteExpense, title: t.deleteConfirm, effect: t.deleteEffect, conflict: t.deleteConflict }}
    summary={<>
      <div>
        <p className="font-semibold">{categories[expense.category][lang]}</p>
        <p dir="ltr" className="money text-sm text-muted-foreground">{readableDate(payment.paidOn, lang)}</p>
      </div>
      <Amount value={payment.originalAmount} currency={payment.currency} className="money font-semibold" />
    </>}
    note={expense.note} onConfirm={() => api.deleteExpense(expense.id, expense.revision)}
    onDeleted={onDeleted} onRefresh={onRefresh} />;
}
