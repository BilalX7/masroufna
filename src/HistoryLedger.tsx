import { AlertCircle, HandCoins, Wallet } from "lucide-react";
import type { ReactNode } from "react";
import type { Language } from "../shared/expenses.ts";
import type { Transaction, TransactionType } from "../shared/transactions.ts";
import { Amount } from "./components/Amount.tsx";
import { CategoryChip, CategoryIcon, categoryName } from "./components/CategoryMark.tsx";
import { Button } from "./components/ui.tsx";
import { copy, errorMessage, historyResultCount, parentName, readableDate } from "./copy.ts";
import type { HistoryResultsState, HistoryTotals } from "./useHistory.ts";

export type HistoryRow = Pick<Transaction, "id" | "type" | "effectiveDate" | "note" | "category" | "recorder" | "originalAmount" | "currency" | "usdEquivalent" | "voided">;

function HistoryAmounts({ row, lang }: { row: HistoryRow; lang: Language }) {
  const t = copy[lang];
  const isLbp = row.currency === "LBP";
  return <span className="grid justify-items-start gap-0.5">
    <span>
      {isLbp && <span className="sr-only">{t.usdEquivalent} </span>}
      <Amount value={isLbp ? row.usdEquivalent : row.originalAmount} currency="USD"
        minimumFractionDigits={2} className="money font-semibold" />
    </span>
    {isLbp && <span className="text-xs text-muted-foreground">
      <span className="sr-only">{t.original} </span>
      <Amount value={row.originalAmount} currency="LBP" className="money" />
    </span>}
  </span>;
}

export function HistoryDate({ value, lang }: { value: string; lang: Language }) {
  return <time dateTime={value} dir="ltr" className="numerals money inline-block"><bdi>{readableDate(value, lang)}</bdi></time>;
}

function StatusBadge({ voided, lang }: { voided: boolean; lang: Language }) {
  return <span className="history-status inline-flex w-fit rounded-full px-2.5 py-1 text-xs font-medium" data-voided={voided}>
    {voided ? copy[lang].voidedStatus : copy[lang].paidStatus}
  </span>;
}

function HistorySummary({ summary, lang, type, onClear }: {
  summary: HistoryTotals; lang: Language; type: TransactionType; onClear?: () => void;
}) {
  const t = copy[lang];
  return <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 text-sm text-muted-foreground">
    <div className="flex flex-wrap items-center gap-x-2">
      <p role="status" className="money">{historyResultCount(summary.matchCount, lang, type)}</p>
      {onClear && <Button variant="ghost" className="min-h-9 rounded-full px-3 text-primary" onClick={onClear}>{t.historyClearFilters}</Button>}
    </div>
    <dl className="ms-auto grid justify-items-end gap-0.5">
      <div className="flex items-baseline gap-2">
        <dt>{type === "income" ? t.incomeHistoryTotal : t.historyTotal}</dt>
        <dd><Amount value={summary.convertedTotal} currency="USD" minimumFractionDigits={2} className="money text-base font-semibold text-foreground" /></dd>
      </div>
      <div className="flex flex-wrap items-baseline justify-end gap-x-2 text-xs">
        <dt>{type === "income" ? t.receivedByCurrency : t.paidByCurrency}</dt>
        <dd><Amount value={summary.originalTotals.USD} currency="USD" minimumFractionDigits={2} className="money" /> · <Amount value={summary.originalTotals.LBP} currency="LBP" className="money" /></dd>
      </div>
    </dl>
  </div>;
}

export function HistoryRows<Row extends HistoryRow>({ rows, lang, type, onOpen, renderActions }: {
  rows: Row[]; lang: Language; type: TransactionType; onOpen: (row: Row) => void; renderActions?: (row: Row) => ReactNode;
}) {
  const t = copy[lang];
  const title = type === "income" ? t.income : t.expenses;
  const detailsLabel = type === "income" ? t.incomeDetails : t.details;
  const columns = [type === "income" ? t.incomeDate : t.date, t.note, t.category, type === "income" ? t.incomeAmount : t.amount, t.recorder];
  if (renderActions) columns.push(t.expenseActions);
  const actions = (row: Row) => renderActions && <div className="flex items-center gap-0.5">{renderActions(row)}</div>;

  return <div className="history-card">
    <div className="hidden overflow-x-auto md:block">
      <table aria-label={title} className="history-table w-full text-sm">
        <thead className="bg-muted text-xs text-muted-foreground">
          <tr>{columns.map(column => <th key={column} scope="col" className="py-3.5 font-medium">{column}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map(row => {
            const { id, effectiveDate, note, category, recorder, voided } = row;
            const label = note || categoryName(category, lang);
            return <tr key={id} className="history-entry hover:bg-muted/55" data-voided={Boolean(voided)}>
              <td className="whitespace-nowrap py-4"><HistoryDate value={effectiveDate} lang={lang} /></td>
              <td className="max-w-56 py-4">
                {note ? <button type="button" className="history-label block w-full truncate rounded-sm text-start font-semibold hover:underline"
                  aria-label={`${detailsLabel} · ${label}`} onClick={() => onOpen(row)}><bdi>{note}</bdi></button> : "—"}
                {voided && <span className="sr-only">{t.voidedStatus}</span>}
              </td>
              <td className="py-4">{note ? <CategoryChip category={category} lang={lang} /> :
                <button type="button" className="rounded-full hover:underline" aria-label={`${detailsLabel} · ${label}`} onClick={() => onOpen(row)}>
                  <CategoryChip category={category} lang={lang} />
                </button>}
              </td>
              <td className="history-amount py-4"><HistoryAmounts row={row} lang={lang} /></td>
              <td className="whitespace-nowrap py-4">{parentName(recorder, lang)}</td>
              {renderActions && <td>{actions(row)}</td>}
            </tr>;
          })}
        </tbody>
      </table>
    </div>
    <ul aria-label={title} className="divide-y divide-border md:hidden">
      {rows.map(row => {
        const { id, effectiveDate, note, category, recorder, voided } = row;
        const label = note || categoryName(category, lang);
        return <li key={id} className="history-entry grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2.5 px-3 py-3" data-voided={Boolean(voided)}>
          <CategoryIcon category={category} className="size-9 rounded-xl" />
          <div className="grid min-w-0 gap-0.5">
            <button type="button" dir="auto" className={`history-label ${note ? "truncate" : "whitespace-normal [overflow-wrap:anywhere]"} text-start font-semibold hover:underline`}
              aria-label={`${detailsLabel} · ${label}`} onClick={() => onOpen(row)}>{label}</button>
            {note && <span className="text-xs text-muted-foreground">{categoryName(category, lang)}</span>}
            <span className="text-xs text-muted-foreground">
              <HistoryDate value={effectiveDate} lang={lang} /> · {parentName(recorder, lang)}
            </span>
          </div>
          <div className="grid justify-items-end gap-1 text-sm">
            <span className="history-amount text-end"><HistoryAmounts row={row} lang={lang} /></span>
            {row.type === "expense" && <StatusBadge voided={Boolean(voided)} lang={lang} />}
            {actions(row)}
          </div>
        </li>;
      })}
    </ul>
  </div>;
}

export function HistoryResults<Row>({ history, lang, type, renderRows }: {
  history: HistoryResultsState<Row>; lang: Language; type: TransactionType; renderRows: (rows: Row[]) => ReactNode;
}) {
  const t = copy[lang];
  const { page, error, pending, filtered, loadPage, clearFilters } = history;
  const EmptyIcon = type === "income" ? HandCoins : Wallet;
  const emptyMessage = type === "income" ? t.incomeEmpty : t.historyEmpty;
  const noMatches = type === "income" ? t.incomeNoMatches : t.historyNoMatches;
  return <div aria-busy={pending} className="grid gap-3">
    {page && <HistorySummary summary={page.summary} lang={lang} type={type} onClear={filtered && page.summary.matchCount > 0 ? clearFilters : undefined} />}
    {page?.summary.matchCount === 0 && <div className="history-card grid justify-items-center gap-3 px-5 py-12 text-center">
      <span className="history-empty-icon grid size-14 place-items-center rounded-2xl"><EmptyIcon size={25} aria-hidden="true" /></span>
      <p className="font-semibold">{filtered ? noMatches : emptyMessage}</p>
      {filtered && <Button variant="outline" className="rounded-full" onClick={clearFilters}>{t.historyClearFilters}</Button>}
    </div>}
    {page && page.rows.length > 0 && renderRows(page.rows)}
    {error !== null && <div className="history-error flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
      <p role="alert" className="flex items-center gap-2 text-sm"><AlertCircle size={18} className="shrink-0" aria-hidden="true" />{errorMessage(error.code, lang)}</p>
      <Button variant="outline" className="rounded-full" onClick={() => loadPage(error.after)}>{t.retry}</Button>
    </div>}
    {pending && <p role="status" className="text-sm text-muted-foreground">{t.loading}</p>}
    {page?.nextCursor && error === null && <Button variant="outline" className="justify-self-center rounded-full" disabled={pending}
      onClick={() => loadPage(page.nextCursor)}>{t.loadMore}</Button>}
    {page && page.rows.length > 0 && !page.nextCursor && <p role="status" className="text-center text-xs text-muted-foreground">{type === "income" ? t.incomeEndOfHistory : t.endOfHistory}</p>}
  </div>;
}
