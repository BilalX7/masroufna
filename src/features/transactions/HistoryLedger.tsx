import { AlertCircle, ArrowDownLeft, ArrowLeftRight, ArrowUpRight, HandCoins, Wallet } from "lucide-react";
import type { ReactNode } from "react";
import type { Language } from "../../../shared/expenses.ts";
import type { AdjustmentTransaction, ExpenseTransaction, IncomeTransaction, Transaction, TransactionHistoryPage, TransactionKind, TransferTransaction } from "../../../shared/transactions.ts";
import type { Wallet as WalletData } from "../../../shared/wallets.ts";
import { transferEffects } from "../../../shared/transfers.ts";
import { Amount, EffectiveExchangeRate } from "../../components/Amount.tsx";
import { CategoryChip, CategoryIcon, categoryName, useCategoryResolver } from "../categories/CategoryMark.tsx";
import { Button } from "../../components/ui.tsx";
import { copy, errorMessage, historyResultLabel, numberText, parentName, readableDate } from "../../i18n/copy.ts";
import type { HistoryResultsState, HistorySummary as HistorySummaryData, HistoryView } from "./useHistory.ts";

type LedgerFields<T extends Transaction> = Pick<T, "id" | "type" | "source" | "effectiveDate" | "note" | "category" | "recorder" | "originalAmount" | "currency" | "usdEquivalent" | "voided">;
export type HistoryRow = LedgerFields<ExpenseTransaction> | LedgerFields<IncomeTransaction> | LedgerFields<TransferTransaction> | LedgerFields<AdjustmentTransaction>;

function historyPresentation(lang: Language, type: HistoryView) {
  const t = copy[lang];
  if (type === "all") return {
    title: t.transactions, date: t.transactionDate, amount: t.transactionAmount,
    empty: t.transactionsEmpty, noMatches: t.transactionsNoMatches, end: t.transactionsEndOfHistory, EmptyIcon: ArrowLeftRight,
  };
  return type === "income" ? {
    title: t.income, date: t.incomeDate, amount: t.incomeAmount, empty: t.incomeEmpty,
    noMatches: t.incomeNoMatches, end: t.incomeEndOfHistory, EmptyIcon: HandCoins,
  } : {
    title: t.expenses, date: t.date, amount: t.amount, empty: t.historyEmpty,
    noMatches: t.historyNoMatches, end: t.endOfHistory, EmptyIcon: Wallet,
  };
}

type WalletContext = Pick<WalletData, "id" | "currency">;

function walletHistoryAmount(row: HistoryRow, id: string) {
  if (row.type === "expense") return `-${row.originalAmount}`;
  if (row.category !== null || row.type === "adjustment") return row.originalAmount;
  return transferEffects(row.source).find(effect => effect.id === id)?.amount ?? "0";
}

function HistoryAmounts({ row, lang, wallet }: { row: HistoryRow; lang: Language; wallet?: WalletContext }) {
  const t = copy[lang];
  if (wallet) return <Amount value={walletHistoryAmount(row, wallet.id)} currency={wallet.currency} signDisplay="always"
    className="money whitespace-normal font-semibold [overflow-wrap:anywhere]" />;
  if (row.category === null) {
    const exchange = row.type === "adjustment" ? undefined : row.source.exchange;
    return <span className="grid justify-items-end gap-0.5 text-end">
      {exchange && <span className="sr-only">{t.exchangeSent}</span>}
      <Amount value={row.originalAmount} currency={row.currency} minimumFractionDigits={row.currency === "USD" ? 2 : 0} signDisplay={row.type === "adjustment" ? "always" : "auto"}
        className="money whitespace-normal font-semibold [overflow-wrap:anywhere]" />
      {exchange && <>
        <span className="sr-only">{t.exchangeReceived}</span>
        <Amount value={exchange.receivedAmount} currency={exchange.receivedCurrency} className="money whitespace-normal font-semibold [overflow-wrap:anywhere]" />
        <span className="text-xs text-muted-foreground"><span className="sr-only">{t.effectiveExchangeRate} </span>
          <EffectiveExchangeRate value={exchange.effectiveRate} />
        </span>
      </>}
    </span>;
  }
  const isLbp = row.currency === "LBP";
  return <span className="grid min-w-0 justify-items-end gap-0.5 text-end">
    <span className="min-w-0 max-w-full">
      {isLbp && <span className="sr-only">{t.usdEquivalent} </span>}
      <Amount value={isLbp ? row.usdEquivalent : row.originalAmount} currency="USD"
        minimumFractionDigits={2} className="money whitespace-normal font-semibold [overflow-wrap:anywhere]" />
    </span>
    {isLbp && <span className="min-w-0 max-w-full text-xs text-muted-foreground">
      <span className="sr-only">{t.original} </span>
      <Amount value={row.originalAmount} currency="LBP" className="money whitespace-normal [overflow-wrap:anywhere]" />
    </span>}
  </span>;
}

export function HistoryDate({ value, lang }: { value: string; lang: Language }) {
  return <time dateTime={value} dir="ltr" className="numerals money inline-block"><bdi>{readableDate(value, lang)}</bdi></time>;
}

function VoidedBadge({ lang }: { lang: Language }) {
  return <span className="history-status inline-flex w-fit rounded-full px-2.5 py-1 text-xs font-medium" data-voided="true">
    {copy[lang].voidedStatus}
  </span>;
}

function TransactionBadge({ type, lang }: { type: TransactionKind; lang: Language }) {
  const t = copy[lang];
  const Icon = type === "income" ? ArrowDownLeft : type === "expense" ? ArrowUpRight : ArrowLeftRight;
  return <span className={`inline-flex w-fit items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold ${type === "income" ? "bg-sage-soft text-primary" : type === "expense" ? "bg-coral-soft text-destructive" : "bg-muted text-primary"}`}>
    <Icon size={14} strokeWidth={1.8} aria-hidden="true" />{t[type]}
  </span>;
}

function TransactionWalletLabel({ row, lang, className, walletContext, archivedWallets }: {
  row: HistoryRow; lang: Language; className?: string; walletContext?: WalletContext; archivedWallets?: ReadonlySet<string>;
}) {
  const t = copy[lang];
  const styles = `text-xs text-muted-foreground [overflow-wrap:anywhere] ${className ?? ""}`;
  const name = (wallet: { id: string; name: string }) =>
    <><bdi>{wallet.name}</bdi>{archivedWallets?.has(wallet.id) && <> · {t.walletArchivedStatus}</>}</>;
  if (row.type === "adjustment") return !walletContext && <span className={styles}>{name(row.source.wallet)}</span>;
  if (row.category === null) return <span className={styles}>
    <span className="sr-only">{t.transferFrom} </span>{name(row.source.from)} <span aria-hidden className="inline-block rtl:rotate-180">→</span>{" "}
    <span className="sr-only">{t.transferTo} </span>{name(row.source.to)}
  </span>;
  const wallet = row.type === "income" ? row.source.wallet : row.source.payment.wallet;
  const excluded = row.voided || wallet?.includedInOpeningBalance;
  if (walletContext && !excluded) return null;
  return <span className={styles}>
    {!walletContext && (wallet ? name(wallet) : row.type === "income" ? t.walletUnlinked : t.walletUnlinkedExpense)}
    {wallet?.includedInOpeningBalance && <>{!walletContext && " · "}{t.walletHistorical}</>}
    {wallet && (excluded || !walletContext && row.type === "expense") &&
      <span className="block">{t.walletEffect} <Amount value={excluded ? "0" : `-${row.originalAmount}`} currency={row.currency} className="money" /></span>}
  </span>;
}

function CurrencyTotals({ totals, separate = false }: { totals: TransactionHistoryPage["summary"]["received"]["originalTotals"]; separate?: boolean }) {
  return <><Amount value={totals.USD} currency="USD" minimumFractionDigits={2} className="money min-w-0 whitespace-normal [overflow-wrap:anywhere]" />{!separate && " · "}<Amount value={totals.LBP} currency="LBP" className="money min-w-0 whitespace-normal [overflow-wrap:anywhere]" /></>;
}

function CashFlowSummary({ summary, lang }: { summary: TransactionHistoryPage["summary"]; lang: Language }) {
  const t = copy[lang];
  const negative = summary.netCashFlow.startsWith("-");
  const flows = [
    { label: t.incomeHistoryTotal, originalLabel: t.receivedByCurrency, totals: summary.received, Icon: ArrowDownLeft, color: "text-primary" },
    { label: t.historyTotal, originalLabel: t.paidByCurrency, totals: summary.spent, Icon: ArrowUpRight, color: "text-destructive" },
  ];
  const largeAmounts = flows.some(({ totals }) => totals.convertedTotal.length > 14 || totals.originalTotals.LBP.length > 12);
  return <dl className={`grid min-w-0 gap-2 sm:gap-3 lg:grid-cols-3 ${largeAmounts ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-2"}`}>
    {flows.map(({ label, originalLabel, totals, Icon, color }) => <div key={label} className="history-card grid min-w-0 content-start gap-1 p-3 sm:p-4">
      <dt className={`flex items-start gap-1.5 text-sm font-semibold ${color}`}><Icon size={17} strokeWidth={1.8} className="mt-0.5 shrink-0" aria-hidden="true" />{label}</dt>
      <dd className="min-w-0 text-foreground"><Amount value={totals.convertedTotal} currency="USD" minimumFractionDigits={2} className={`money whitespace-normal font-bold [overflow-wrap:anywhere] ${totals.convertedTotal.length > 14 ? "text-base" : "text-lg sm:text-xl"}`} /></dd>
      <dd className="min-w-0 text-xs text-muted-foreground">
        <span className="block">{originalLabel}</span>
        <span className="flex flex-wrap gap-x-2"><CurrencyTotals totals={totals.originalTotals} separate /></span>
      </dd>
    </div>)}
    <div className={`history-card cash-flow-net grid min-w-0 content-start gap-1 p-3 sm:p-4 lg:col-span-1 ${largeAmounts ? "sm:col-span-2" : "col-span-2"}`} data-negative={negative}>
      <dt className="flex items-start gap-1.5 text-sm font-semibold text-muted-foreground"><ArrowLeftRight size={17} strokeWidth={1.8} className="mt-0.5 shrink-0" aria-hidden="true" />{t.netCashFlow}</dt>
      <dd className={`min-w-0 ${negative ? "text-destructive" : "text-primary"}`}><Amount value={summary.netCashFlow} currency="USD" minimumFractionDigits={2} className={`money whitespace-normal font-bold [overflow-wrap:anywhere] ${summary.netCashFlow.length > 14 ? "text-base sm:text-lg" : "text-2xl"}`} /></dd>
    </div>
  </dl>;
}

function HistorySummary({ summary, lang, type, onClear }: {
  summary: HistorySummaryData; lang: Language; type: HistoryView; onClear?: () => void;
}) {
  const t = copy[lang];
  const count = <div className="flex flex-wrap items-center gap-x-2">
      <p role="status"><bdi dir="ltr" className="money">{numberText(String(summary.matchCount))}</bdi>{" "}{historyResultLabel(summary.matchCount, lang, type)}</p>
      {onClear && <Button variant="ghost" className="min-h-9 rounded-full px-3 text-primary motion-safe:transition-transform motion-safe:active:scale-95" onClick={onClear}>{t.historyClearFilters}</Button>}
    </div>;
  if ("received" in summary) return <div className="grid min-w-0 gap-3 text-sm text-muted-foreground">
    {count}<CashFlowSummary summary={summary} lang={lang} />
  </div>;
  return <div className="flex min-w-0 flex-wrap items-start justify-between gap-x-4 gap-y-2 text-sm text-muted-foreground">
    {count}
    <dl className="ms-auto grid min-w-0 max-w-full justify-items-end gap-0.5 text-end">
      <div className="flex min-w-0 max-w-full flex-wrap items-baseline justify-end gap-x-2">
        <dt>{type === "income" ? t.incomeHistoryTotal : t.historyTotal}</dt>
        <dd className="min-w-0 max-w-full"><Amount value={summary.convertedTotal} currency="USD" minimumFractionDigits={2} className="money whitespace-normal text-base font-semibold text-foreground [overflow-wrap:anywhere]" /></dd>
      </div>
      <div className="flex min-w-0 max-w-full flex-wrap items-baseline justify-end gap-x-2 text-xs">
        <dt>{type === "income" ? t.receivedByCurrency : t.paidByCurrency}</dt>
        <dd className="min-w-0 max-w-full"><CurrencyTotals totals={summary.originalTotals} /></dd>
      </div>
    </dl>
  </div>;
}

export function HistoryRows<Row extends HistoryRow>({ rows, lang, type, wallet, archivedWallets, onOpen, renderActions }: {
  rows: Row[]; lang: Language; type: HistoryView; onOpen: (row: Row) => void; renderActions?: (row: Row) => ReactNode;
  wallet?: WalletContext; archivedWallets?: ReadonlySet<string>;
}) {
  const t = copy[lang];
  const resolve = useCategoryResolver();
  const labels = historyPresentation(lang, type);
  const combined = type === "all";
  const columns = [
    { label: labels.date }, ...(combined ? [{ label: t.transactionType }] : []),
    { label: t.note }, { label: t.category }, { label: labels.amount, className: "history-amount-column" },
    { label: t.recorder, className: "history-recorder-column" },
  ];
  if (renderActions) columns.push({ label: t.expenseActions, className: "history-actions-column" });
  const actions = (row: Row) => renderActions && <div className="flex items-center gap-0.5">{renderActions(row)}</div>;
  const detailLabel = (row: Row) => ({ income: t.incomeDetails, expense: t.details, transfer: t.transferDetails,
    exchange: t.exchangeDetails, adjustment: t.adjustmentDetails })[row.type];
  const amountColor = (row: Row) => combined && !row.voided && row.category !== null ? row.type === "income" ? "text-primary" : "text-destructive" : "";

  return <div className="history-card min-w-0">
    {!wallet && <div className="hidden overflow-x-auto md:block">
      <table aria-label={labels.title} className="history-table w-full text-sm">
        <thead className="bg-muted text-xs text-muted-foreground">
          <tr>{columns.map(({ label, className }) => <th key={label} scope="col" className={`py-3.5 font-medium ${className ?? ""}`}>{label}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map(row => {
            const { id, effectiveDate, note, category, recorder, voided } = row;
            const label = note || (category ? categoryName(resolve(category), lang) : t[row.type]);
            return <tr key={id} className="history-entry hover:bg-muted/55" data-voided={Boolean(voided)}>
              <td className="whitespace-nowrap py-4"><HistoryDate value={effectiveDate} lang={lang} /></td>
              {combined && <td className="py-4"><div className="grid gap-1"><TransactionBadge type={row.type} lang={lang} />{voided && <VoidedBadge lang={lang} />}</div></td>}
              <td className="max-w-56 py-4">
                {note || category === null ? <button type="button" className="history-label block w-full truncate rounded-sm text-start font-semibold hover:underline"
                  aria-label={`${detailLabel(row)} · ${label}`} onClick={() => onOpen(row)}><bdi>{label}</bdi></button> : "—"}
                {voided && !combined && <span className="sr-only">{t.voidedStatus}</span>}
                <TransactionWalletLabel row={row} lang={lang} className="mt-1 block" archivedWallets={archivedWallets} />
              </td>
              <td className="py-4">{category === null ? "—" : note ? <CategoryChip category={category} lang={lang} showIcon={row.type === "income"} /> :
                <button type="button" className="rounded-full hover:underline" aria-label={`${detailLabel(row)} · ${label}`} onClick={() => onOpen(row)}>
                  <CategoryChip category={category} lang={lang} showIcon={row.type === "income"} />
                </button>}
              </td>
              <td className={`history-amount history-amount-column py-4 ${combined ? "min-w-32" : ""} ${amountColor(row)}`}><HistoryAmounts row={row} lang={lang} /></td>
              <td className="history-recorder-column whitespace-nowrap py-4">{parentName(recorder, lang)}</td>
              {renderActions && <td className="history-actions-column">{actions(row)}</td>}
            </tr>;
          })}
        </tbody>
      </table>
    </div>}
    <ul aria-label={wallet ? t.walletHistory : labels.title} className={`divide-y divide-border ${wallet ? "" : "md:hidden"}`}>
      {rows.map(row => {
        const { id, effectiveDate, note, category, recorder, voided } = row;
        const label = note || (category ? categoryName(resolve(category), lang) : t[row.type]);
        return <li key={id} className="history-entry flex flex-wrap items-start gap-2.5 px-3 py-3" data-voided={Boolean(voided)}>
          <div className="flex min-w-0 flex-[1_1_8.5rem] items-start gap-2.5">
            {category === null ? <span className="history-empty-icon grid size-9 shrink-0 place-items-center rounded-xl"><ArrowLeftRight size={17} aria-hidden /></span> :
              <CategoryIcon category={category} className="size-9 rounded-xl" />}
            <div className="grid min-w-0 flex-1 gap-0.5">
              <button type="button" dir="auto" className={`history-label ${note ? "truncate" : "whitespace-normal [overflow-wrap:anywhere]"} text-start font-semibold hover:underline`}
                aria-label={`${detailLabel(row)} · ${label}`} onClick={() => onOpen(row)}>{label}</button>
              {combined && <TransactionBadge type={row.type} lang={lang} />}
              {note && category && <span dir="auto" className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{categoryName(resolve(category), lang)}</span>}
              <span className="text-xs text-muted-foreground">
                <HistoryDate value={effectiveDate} lang={lang} /> · {parentName(recorder, lang)}
              </span>
              <TransactionWalletLabel row={row} lang={lang} walletContext={wallet} archivedWallets={archivedWallets} />
            </div>
          </div>
          <div className="ms-auto grid min-w-0 max-w-full justify-items-end gap-1 text-sm">
            <span className={`history-amount min-w-0 max-w-full text-end ${amountColor(row)}`}><HistoryAmounts row={row} lang={lang} wallet={wallet} /></span>
            {voided && <VoidedBadge lang={lang} />}
            {actions(row)}
          </div>
        </li>;
      })}
    </ul>
  </div>;
}

export function HistoryResults<Row>({ history, lang, type, walletHistory = false, renderRows }: {
  history: HistoryResultsState<Row>; lang: Language; type: HistoryView; walletHistory?: boolean; renderRows: (rows: Row[]) => ReactNode;
}) {
  const t = copy[lang];
  const { page, error, pending, filtered, loadPage, clearFilters } = history;
  const { EmptyIcon, empty, noMatches, end } = historyPresentation(lang, type);
  return <div aria-busy={pending} className="grid min-w-0 grid-cols-1 gap-3">
    {page && !walletHistory && <HistorySummary summary={page.summary} lang={lang} type={type} onClear={filtered && page.summary.matchCount > 0 ? clearFilters : undefined} />}
    {page?.summary.matchCount === 0 && <div className="history-card grid justify-items-center gap-3 px-5 py-12 text-center">
      <span className="history-empty-icon grid size-14 place-items-center rounded-2xl"><EmptyIcon size={25} strokeWidth={1.8} aria-hidden="true" /></span>
      <p className="font-semibold">{walletHistory ? t.walletHistoryEmpty : filtered ? noMatches : empty}</p>
      {filtered && <Button variant="outline" className="rounded-full motion-safe:transition-transform motion-safe:active:scale-95" onClick={clearFilters}>{t.historyClearFilters}</Button>}
    </div>}
    {page && page.rows.length > 0 && renderRows(page.rows)}
    {error !== null && <div className="history-error flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
      <p role="alert" className="flex items-center gap-2 text-sm"><AlertCircle size={18} strokeWidth={1.8} className="shrink-0" aria-hidden="true" />{errorMessage(error.code, lang)}</p>
      <Button variant="outline" className="rounded-full motion-safe:transition-transform motion-safe:active:scale-95" onClick={() => loadPage(error.after)}>{t.retry}</Button>
    </div>}
    {pending && <p role="status" className="text-sm text-muted-foreground">{t.loading}</p>}
    {page?.nextCursor && error === null && <Button variant="outline" className="justify-self-center rounded-full motion-safe:transition-transform motion-safe:active:scale-95" disabled={pending}
      onClick={() => loadPage(page.nextCursor)}>{t.loadMore}</Button>}
    {page && page.rows.length > 0 && !page.nextCursor && <p role="status" className="text-center text-xs text-muted-foreground">{end}</p>}
  </div>;
}
