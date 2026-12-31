import type { Language } from "../../../shared/expenses.ts";
import type { Income } from "../../../shared/income.ts";
import { api } from "../../lib/api.ts";
import { Amount } from "../../components/Amount.tsx";
import { CategoryLabel } from "../categories/CategoryMark.tsx";
import { copy } from "../../i18n/copy.ts";
import { DeleteRecordAction } from "../../components/DeleteRecordAction.tsx";
import { HistoryDate } from "../transactions/HistoryLedger.tsx";

export function DeleteIncomeAction({ income, revision, lang, iconOnly = false, onDeleted, onRefresh }: {
  income: Income; revision: number; lang: Language; iconOnly?: boolean; onDeleted: () => void; onRefresh: () => void;
}) {
  const t = copy[lang];
  return <DeleteRecordAction lang={lang} iconOnly={iconOnly}
    labels={{ action: t.deleteIncome, title: t.deleteIncomeConfirm, effect: t.deleteIncomeEffect,
      conflict: t.deleteIncomeConflict, notFound: t.incomeNotFound, refresh: t.refreshIncome, forbidden: t.incomeAccessDenied }}
    summary={<>
      <div>
        <p className="font-semibold"><CategoryLabel category={income.category} lang={lang} /></p>
        <span className="text-sm text-muted-foreground"><HistoryDate value={income.receivedOn} lang={lang} /></span>
      </div>
      <Amount value={income.originalAmount} currency={income.currency} minimumFractionDigits={income.currency === "USD" ? 2 : 0} className="money whitespace-normal font-semibold [overflow-wrap:anywhere]" />
    </>}
    note={income.note} onConfirm={confirmedBalances => api.deleteIncome(income.id, revision, confirmedBalances)}
    feedback={{ successTitle: t.incomeDeleted, reviewKey: revision, lookup: async () => (await api.incomeDetails(income.id, new AbortController().signal)).revision }}
    onDeleted={onDeleted} onRefresh={onRefresh} />;
}
