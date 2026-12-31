import { debtDeletionReview, repaymentDeletionReview, type Debt, type DebtRepayment } from "../../../shared/debts.ts";
import type { Language } from "../../../shared/expenses.ts";
import { api, ApiError } from "../../lib/api.ts";
import { copy, numberText } from "../../i18n/copy.ts";
import { Amount } from "../../components/Amount.tsx";
import { DebtDate } from "./DebtCorrectionHistory.tsx";
import { DeleteRecordAction } from "../../components/DeleteRecordAction.tsx";

export function DeleteDebtAction({ debt, lang, onDeleted, onRefresh }: {
  debt: Debt; lang: Language; onDeleted: () => void; onRefresh: () => void;
}) {
  const t = copy[lang];
  const review = debtDeletionReview(debt);
  return <DeleteRecordAction lang={lang}
    labels={{ action: t.deleteDebt, title: t.deleteDebtConfirm, effect: t.deleteDebtEffect, conflict: t.debtDeleteConflict, forbidden: t.debtDeleteDenied }}
    summary={<>
      <bdi className="min-w-0 font-semibold [overflow-wrap:anywhere]">{debt.otherParty}</bdi>
      <span className="text-sm">{t.deleteDebtRepayments} <bdi dir="ltr" className="money font-semibold">{numberText(String(debt.repayments.length), {}, lang)}</bdi></span>
    </>}
    note={null} onConfirm={() => api.deleteDebt(debt.id, review)}
    feedback={{ successTitle: t.debtDeleted, reviewKey: JSON.stringify(review),
      lookup: async () => JSON.stringify(debtDeletionReview(await api.debtDetails(debt.id))),
    }}
    onDeleted={onDeleted} onRefresh={onRefresh} />;
}

export function DeleteRepaymentAction({ debt, repayment, lang, onDeleted, onRefresh }: {
  debt: Debt; repayment: DebtRepayment; lang: Language; onDeleted: (debt: Debt) => void; onRefresh: () => void;
}) {
  const t = copy[lang];
  const review = repaymentDeletionReview(debt, repayment);
  return <DeleteRecordAction lang={lang}
    labels={{ action: t.deleteDebtRepayment, title: t.deleteDebtRepaymentConfirm, effect: t.deleteDebtRepaymentEffect, conflict: t.debtDeleteConflict, forbidden: t.debtDeleteDenied }}
    summary={<>
      <div className="min-w-0">
        <bdi className="font-semibold [overflow-wrap:anywhere]">{debt.otherParty}</bdi>
        <div className="text-sm"><DebtDate value={repayment.repaidOn} lang={lang} /></div>
      </div>
      <Amount value={repayment.amount} currency={debt.currency} className="money font-semibold" />
    </>}
    note={null} onConfirm={() => api.deleteDebtRepayment(debt.id, repayment.id, review)}
    feedback={{ successTitle: t.debtRepaymentDeleted, reviewKey: JSON.stringify(review),
      lookup: async () => {
        const current = await api.debtDetails(debt.id);
        const existing = current.repayments.find(entry => entry.id === repayment.id);
        if (!existing) throw new ApiError("not-found");
        return JSON.stringify(repaymentDeletionReview(current, existing));
      },
    }}
    onDeleted={result => onDeleted(result.debt)} onRefresh={onRefresh} />;
}
