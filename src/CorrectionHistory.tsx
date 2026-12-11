import { categories, type Correction, type Language } from "../shared/expenses.ts";
import { maxPaymentRateDecimals } from "../shared/money.ts";
import { Amount } from "./components/Amount.tsx";
import { copy, numberText, parentName, readableBillingMonths, readableDate } from "./copy.ts";

export function CorrectionHistory({ corrections, lang }: { corrections: Correction[]; lang: Language }) {
  if (corrections.length === 0) return null;
  const t = copy[lang];
  const dateTime = new Intl.DateTimeFormat(lang === "ar" ? "ar-LB" : "en-LB", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Beirut",
  });
  return <details className="mt-4 rounded-xl border border-border px-4">
    <summary className="cursor-pointer py-3 font-semibold">{t.correctionHistory}</summary>
    <ol className="divide-y divide-border border-t border-border">
      {corrections.map(({ id, correctedBy, correctedAt, previousValues }) => {
        const { category, original, rate, payer, paidOn, billingMonths } = previousValues;
        const values = [
          { label: t.amount, value: original && <Amount value={original.amount} currency={original.currency} lang={lang} /> },
          { label: t.rate, value: rate === null ? t.none : rate && <bdi dir="ltr">{numberText(rate, lang, { maximumFractionDigits: maxPaymentRateDecimals })}</bdi> },
          { label: t.category, value: category && categories[category][lang] },
          { label: t.payer, value: payer && parentName(payer, lang) },
          { label: t.date, value: paidOn && readableDate(paidOn, lang) },
          { label: t.billingMonths, value: billingMonths === null ? t.none : billingMonths && readableBillingMonths(billingMonths, lang) },
        ];
        return <li key={id} className="py-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <p className="font-semibold">{parentName(correctedBy, lang)}</p>
            <time dateTime={correctedAt} className="text-sm text-muted-foreground">{dateTime.format(new Date(correctedAt))}</time>
          </div>
          <p className="mt-2 text-sm font-semibold">{t.previousValues}</p>
          <dl className="mt-1 grid gap-1 text-sm">
            {values.filter(field => field.value !== undefined).map(field => <div key={field.label} className="flex flex-wrap justify-between gap-x-3">
              <dt className="text-muted-foreground">{field.label}</dt><dd className="ms-auto text-end">{field.value}</dd>
            </div>)}
          </dl>
        </li>;
      })}
    </ol>
  </details>;
}
