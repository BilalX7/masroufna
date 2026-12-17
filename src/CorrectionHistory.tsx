import { categories, type Correction, type Language, type Parent } from "../shared/expenses.ts";
import { Amount, ExchangeRate } from "./components/Amount.tsx";
import { copy, parentName, readableDate, readableDateTime } from "./copy.ts";

export function CorrectionHistory({ corrections, recorder, lang }: { corrections: Correction[]; recorder?: Parent; lang: Language }) {
  const visibleCorrections = corrections.filter(({ previousValues }) =>
    Object.keys(previousValues).some(field => field !== "billingMonths"));
  if (visibleCorrections.length === 0 && !recorder) return null;
  const t = copy[lang];
  return <details className="mt-4 rounded-xl border border-border px-4">
    <summary className="cursor-pointer py-3 font-semibold">{recorder ? `${t.recorder} · ${t.correctionHistory}` : t.correctionHistory}</summary>
    {recorder && <dl className="flex justify-between gap-3 border-t border-border py-3 text-sm">
      <dt className="font-semibold text-muted-foreground">{t.recorder}</dt><dd>{parentName(recorder, lang)}</dd>
    </dl>}
    {visibleCorrections.length > 0 && <ol className="divide-y divide-border border-t border-border">
      {visibleCorrections.map(({ id, correctedBy, correctedAt, previousValues }) => {
        const { category, original, rate, payer, paidOn, note } = previousValues;
        const values = [
          { label: t.amount, value: original && <Amount value={original.amount} currency={original.currency} /> },
          { label: t.rate, value: rate === null ? t.none : rate && <ExchangeRate value={rate} /> },
          { label: t.category, value: category && categories[category][lang] },
          { label: t.payer, value: payer && parentName(payer, lang) },
          { label: t.date, value: paidOn && readableDate(paidOn, lang) },
          { label: t.note, value: note === null ? t.none : note && <span dir="auto" className="whitespace-pre-wrap [overflow-wrap:anywhere]">{note}</span> },
        ];
        return <li key={id} className="py-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <p className="font-semibold">{parentName(correctedBy, lang)}</p>
            <time dateTime={correctedAt} className="text-sm text-muted-foreground">{readableDateTime(correctedAt, lang)}</time>
          </div>
          <p className="mt-2 text-sm font-semibold">{t.previousValues}</p>
          <dl className="mt-1 grid gap-1 text-sm">
            {values.filter(field => field.value !== undefined).map(field => <div key={field.label} className="flex flex-wrap justify-between gap-x-3">
              <dt className="font-semibold text-muted-foreground">{field.label}</dt><dd className="ms-auto min-w-0 text-end">{field.value}</dd>
            </div>)}
          </dl>
        </li>;
      })}
    </ol>}
  </details>;
}
