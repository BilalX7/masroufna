import type { Debt, DebtRepayment } from "../../../shared/debts.ts";
import type { Language } from "../../../shared/expenses.ts";
import { copy, readableDate } from "../../i18n/copy.ts";
import { Amount } from "../../components/Amount.tsx";
import { HistoryPanel } from "../transactions/CorrectionHistory.tsx";

export function DebtDate({ value, lang }: { value: string; lang: Language }) {
  return <time dir="ltr" className="money" dateTime={value}>
    <bdi dir={lang === "ar" ? "rtl" : "ltr"}>{readableDate(value, lang)}</bdi>
  </time>;
}

export function DebtCorrectionHistory({ debt, lang }: { debt: Debt; lang: Language }) {
  const t = copy[lang];
  return <HistoryPanel lang={lang} entries={debt.corrections.map(({ previousValues, ...entry }) => {
    const { otherParty, original, direction, dueDate } = previousValues;
    return { ...entry, values: [
      { label: t.debtOtherParty, value: otherParty && <bdi className="[overflow-wrap:anywhere]">{otherParty}</bdi> },
      { label: t.debtAmount, value: original && <Amount value={original.amount} currency={original.currency} className="money" /> },
      { label: t.debtDirection, value: direction && t.debtDirections[direction] },
      { label: t.debtDueDate, value: dueDate === null ? t.none : dueDate && <DebtDate value={dueDate} lang={lang} /> },
    ].filter(field => field.value !== undefined) };
  })} />;
}

export function RepaymentCorrectionHistory({ repayment, lang }: { repayment: DebtRepayment; lang: Language }) {
  const t = copy[lang];
  return <HistoryPanel lang={lang} entries={repayment.corrections.map(({ previousValues, ...entry }) => {
    const { original, repaidOn } = previousValues;
    return { ...entry, values: [
      { label: t.debtRepaymentAmount, value: original && <Amount value={original.amount} currency={original.currency} className="money" /> },
      { label: t.debtRepaymentDate, value: repaidOn && <DebtDate value={repaidOn} lang={lang} /> },
    ].filter(field => field.value !== undefined) };
  })} />;
}
