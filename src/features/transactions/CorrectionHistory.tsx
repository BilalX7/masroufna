import type { ReactNode } from "react";
import { type Correction, type Language, type Parent } from "../../../shared/expenses.ts";
import type { IncomeCorrection } from "../../../shared/income.ts";
import { Amount, ExchangeRate } from "../../components/Amount.tsx";
import { copy, parentName, readableDate, readableDateTime } from "../../i18n/copy.ts";
import { CategoryLabel } from "../categories/CategoryMark.tsx";

export function CorrectionHistory({ corrections, recorder, lang }: { corrections: Correction[]; recorder?: Parent; lang: Language }) {
  const t = copy[lang];
  const entries = corrections.map(({ previousValues, ...correction }) => {
    const { category, original, rate, payer, paidOn, note, wallet } = previousValues;
    return { ...correction, values: [
      { label: t.amount, value: original && <Amount value={original.amount} currency={original.currency} /> },
      { label: t.rate, value: previousRate(rate, t.none) },
      { label: t.category, value: category && <CategoryLabel category={category} lang={lang} /> },
      { label: t.payer, value: payer && parentName(payer, lang) },
      { label: t.date, value: paidOn && readableDate(paidOn, lang) },
      { label: t.wallet, value: wallet === null ? t.walletUnlinkedExpense : wallet && <><bdi>{wallet.name}</bdi>{wallet.includedInOpeningBalance && <span> · {t.walletHistorical}</span>}</> },
      { label: t.note, value: previousNote(note, t.none) },
    ].filter(field => field.value !== undefined) };
  }).filter(entry => entry.values.length > 0);
  return <HistoryPanel entries={entries} recorder={recorder} lang={lang} />;
}

export function IncomeCorrectionHistory({ corrections, lang }: { corrections: IncomeCorrection[]; lang: Language }) {
  const t = copy[lang];
  const entries = corrections.map(({ previousValues, ...correction }) => {
    const { original, rate, receivedOn, note, category, wallet } = previousValues;
    return { ...correction, values: [
      { label: t.incomeAmount, value: original && <Amount value={original.originalAmount} currency={original.currency} className="money font-semibold" /> },
      { label: t.incomeRate, value: previousRate(rate, t.none) },
      { label: t.category, value: category && <CategoryLabel category={category} lang={lang} /> },
      { label: t.incomeDate, value: receivedOn && <time dateTime={receivedOn} dir="ltr" className="money"><bdi>{readableDate(receivedOn, lang)}</bdi></time> },
      { label: t.wallet, value: wallet === null ? t.walletUnlinked : wallet && <><bdi>{wallet.name}</bdi>{wallet.includedInOpeningBalance && <span> · {t.walletHistorical}</span>}</> },
      { label: t.note, value: previousNote(note, t.none) },
    ].filter(field => field.value !== undefined) };
  });
  return <HistoryPanel entries={entries} lang={lang} />;
}

function previousRate(rate: string | null | undefined, none: string) {
  return rate === null ? none : rate && <span className="font-semibold"><ExchangeRate value={rate} /></span>;
}

function previousNote(note: string | null | undefined, none: string) {
  return note === null ? none : note && <span dir="auto" className="whitespace-pre-wrap [overflow-wrap:anywhere]">{note}</span>;
}

type HistoryEntry = Pick<Correction, "id" | "correctedBy" | "correctedAt"> & {
  values: { label: string; value: ReactNode }[];
  note?: string;
};

export function HistoryPanel({ entries, recorder, lang, title }: { entries: HistoryEntry[]; recorder?: Parent; lang: Language; title?: string }) {
  if (entries.length === 0 && !recorder) return null;
  const t = copy[lang];
  return <details className="mt-4 rounded-xl border border-border px-4">
    <summary className="cursor-pointer py-3 font-semibold">{title ?? (recorder ? `${t.recorder} · ${t.correctionHistory}` : t.correctionHistory)}</summary>
    {recorder && <dl className="flex justify-between gap-3 border-t border-border py-3 text-sm">
      <dt className="font-semibold text-muted-foreground">{t.recorder}</dt><dd>{parentName(recorder, lang)}</dd>
    </dl>}
    {entries.length > 0 && <ol className="divide-y divide-border border-t border-border">
      {entries.map(({ id, correctedBy, correctedAt, values, note }) =>
        <li key={id} className="py-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <p dir="auto" className="font-semibold">{parentName(correctedBy, lang)}</p>
            <time dateTime={correctedAt} dir="ltr" className="money text-sm text-muted-foreground"><bdi>{readableDateTime(correctedAt, lang)}</bdi></time>
          </div>
          {!title && <p className="mt-2 text-sm font-semibold">{t.previousValues}</p>}
          <dl className="mt-1 grid gap-1 text-sm">
            {values.map(field => <div key={field.label} className="flex flex-wrap justify-between gap-x-3">
              <dt className="font-semibold text-muted-foreground">{field.label}</dt><dd className="ms-auto min-w-0 text-end">{field.value}</dd>
            </div>)}
          </dl>
          {note && <p dir="auto" className="mt-2 whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{note}</p>}
        </li>
      )}
    </ol>}
  </details>;
}
