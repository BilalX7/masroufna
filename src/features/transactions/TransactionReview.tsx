import type { Expense, Language } from "../../../shared/expenses.ts";
import type { Income } from "../../../shared/income.ts";
import { copy, parentName, readableDate } from "../../i18n/copy.ts";
import { Amount, ExchangeRate } from "../../components/Amount.tsx";
import { CategoryLabel } from "../categories/CategoryMark.tsx";

export function transactionDate(record: Expense | Income) {
  return "payment" in record ? record.payment.paidOn : record.receivedOn;
}

export function TransactionReview({ record, lang }: { record: Expense | Income; lang: Language }) {
  const t = copy[lang];
  const amount = "payment" in record ? record.payment : record;
  return <div className="space-y-1 text-start text-sm">
    <div className="flex flex-wrap justify-between gap-2 font-semibold">
      <CategoryLabel category={record.category} lang={lang} />
      <Amount className="money" value={amount.originalAmount} currency={amount.currency} />
    </div>
    <p className="text-muted-foreground"><bdi dir="ltr" className="money">{readableDate(transactionDate(record), lang)}</bdi></p>
    <p className="text-muted-foreground"><bdi>{parentName("payment" in record ? record.payment.payer : record.recorder, lang)}</bdi></p>
    {amount.rate !== null && <p>{t.rate} · <ExchangeRate value={amount.rate} /></p>}
    {record.note && <p dir="auto" className="[overflow-wrap:anywhere]">{record.note}</p>}
  </div>;
}
