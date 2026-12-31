import { type Expense, type Language } from "../../../shared/expenses.ts";
import { api } from "../../lib/api.ts";
import { Amount } from "../../components/Amount.tsx";
import { copy, readableDate } from "../../i18n/copy.ts";
import { DeleteRecordAction } from "../../components/DeleteRecordAction.tsx";
import { CategoryLabel } from "../categories/CategoryMark.tsx";

export function DeleteExpenseAction({ expense, lang, iconOnly = false, onDeleted, onRefresh }: {
  expense: Expense; lang: Language; iconOnly?: boolean; onDeleted: () => void; onRefresh: () => void;
}) {
  const t = copy[lang];
  const { payment } = expense;
  return <DeleteRecordAction lang={lang} iconOnly={iconOnly}
    labels={{ action: t.deleteExpense, title: t.deleteConfirm, effect: t.deleteEffect, conflict: t.deleteConflict }}
    summary={<>
      <div>
        <CategoryLabel category={expense.category} lang={lang} />
        <p dir="ltr" className="money text-sm text-muted-foreground">{readableDate(payment.paidOn, lang)}</p>
      </div>
      <Amount value={payment.originalAmount} currency={payment.currency} className="money font-semibold" />
    </>}
    note={expense.note} onConfirm={confirmedBalances => api.deleteExpense(expense.id, expense.revision, confirmedBalances)}
    feedback={{ successTitle: t.expenseDeleted, reviewKey: expense.revision, lookup: async () => (await api.lookup(expense.id)).revision }}
    onDeleted={onDeleted} onRefresh={onRefresh} />;
}
