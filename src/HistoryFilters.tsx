import { ChevronDown, Search } from "lucide-react";
import { expenseNoteMaxLength, type ExpenseHistoryFilters, type Language } from "../shared/expenses.ts";
import { incomeNoteMaxLength } from "../shared/income.ts";
import { transactionKinds, unlinkedWalletFilter, type IncomeHistoryFilters, type TransactionHistoryFilters } from "../shared/transactions.ts";
import { Input, Select } from "./components/ui.tsx";
import { copy, parentName, readableDate } from "./copy.ts";
import type { HistoryOptions } from "./useHistory.ts";
import { useWorkspaceCategories } from "./WorkspaceCategories.tsx";
import { categoryName } from "./components/CategoryMark.tsx";
import { CategoryPicker } from "./components/CategoryPicker.tsx";

type Selection = { value: string; label: string };
function Filter({ label, all, value, options, onChange, monthLanguage }: {
  label: string; all: string; value: string; options: Selection[]; onChange: (value: string) => void; monthLanguage?: Language;
}) {
  const renderOption = (option: Selection) => <option key={option.value} value={option.value} dir={monthLanguage ? "ltr" : undefined}>{option.label}</option>;
  return <div className="relative min-w-0">
    <Select aria-label={label} value={value} onChange={event => onChange(event.target.value)}
      dir={monthLanguage && value ? "ltr" : undefined}
      className={`history-filter-control appearance-none ${monthLanguage && value ? monthLanguage === "ar" ? "money ps-9 pe-3 text-end" : "money pe-9" : "pe-9"}`}>
      <option value="" dir={monthLanguage === "ar" ? "rtl" : undefined}>{all}</option>
      {options.map(renderOption)}
    </Select>
    <ChevronDown strokeWidth={1.8} className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
  </div>;
}

type FilterProps = { lang: Language; options: HistoryOptions } & (
  { type: "expense"; filters: ExpenseHistoryFilters; onChange: (field: keyof ExpenseHistoryFilters, value: string) => void } |
  { type: "all"; filters: TransactionHistoryFilters; onChange: (field: keyof TransactionHistoryFilters, value: string) => void } |
  { type: "income"; filters: IncomeHistoryFilters; onChange: (field: keyof IncomeHistoryFilters, value: string) => void }
);

export function HistoryFilters(props: FilterProps) {
  const { lang, filters, options, onChange, type } = props;
  const t = copy[lang];
  const { data } = useWorkspaceCategories();
  const expenseCategories = (data?.categories ?? []).filter(category => category.type === "expense").map(category => ({ value: category.id, label: categoryName(category, lang) }));
  const months = [...new Set([...(filters.month ? [filters.month] : []), ...options.months])].sort().reverse();
  const view = {
    expense: {
      month: t.month,
      noteLimit: expenseNoteMaxLength, columns: "lg:grid-cols-5", status: { value: "paid", label: t.paidStatus },
    },
    income: {
      month: t.incomeMonth,
      noteLimit: incomeNoteMaxLength, columns: "lg:grid-cols-4", status: null,
    },
    all: {
      month: t.transactionMonth, noteLimit: expenseNoteMaxLength, columns: "lg:grid-cols-4", status: { value: "active", label: t.activeStatus },
    },
  }[type];
  return <div className={`history-card overflow-visible! grid min-w-0 grid-cols-1 gap-2 p-3 sm:grid-cols-2 ${view.columns}`}>
    <div className={`relative min-w-0 sm:col-span-2 ${type === "all" ? "" : "lg:col-span-1"}`}>
      <Search strokeWidth={1.8} className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <Input type="search" aria-label={t.historySearch} placeholder={t.historySearch} value={filters.note}
        maxLength={view.noteLimit} onChange={event => onChange("note", event.target.value)} className="history-filter-control ps-9" />
    </div>
    {type === "expense" ? <Filter label={t.category} all={t.historyAllCategories} value={filters.category} onChange={value => onChange("category", value)}
      options={expenseCategories} /> : <CategoryPicker lang={lang} type={type} value={filters.category} historical onChange={value => onChange("category", value)} />}
    <Filter label={view.month} all={t.historyAllMonths} value={filters.month} monthLanguage={lang} onChange={value => onChange("month", value)}
      options={months.map(value => ({ value, label: readableDate(value, lang, true) }))} />
    <Filter label={t.recorder} all={t.historyAllRecorders} value={filters.recorder} onChange={value => onChange("recorder", value)}
      options={options.recorders.map(person => ({ value: person.id, label: parentName(person, lang) }))} />
    {props.type !== "income" && view.status && <Filter label={t.expenseStatus} all={t.historyAllStatuses} value={props.filters.status} onChange={value => props.onChange("status", value)}
      options={[view.status, { value: "voided", label: t.voidedStatus }]} />}
    {props.type === "all" && <>
      <Filter label={t.transactionType} all={t.historyAllMovementTypes} value={props.filters.type}
        onChange={value => props.onChange("type", value)} options={transactionKinds.map(value => ({ value, label: t[value] }))} />
      <Filter label={t.wallet} all={t.historyAllWallets} value={props.filters.wallet} onChange={value => props.onChange("wallet", value)}
        options={[
          ...(options.wallets ?? []).map(wallet => ({ value: wallet.id, label: `${wallet.name} · ${wallet.currency}${wallet.archived ? ` · ${t.walletArchivedStatus}` : ""}` })),
          { value: unlinkedWalletFilter, label: t.historyUnlinkedWallet },
          ...(props.filters.wallet && props.filters.wallet !== unlinkedWalletFilter && !options.wallets?.some(wallet => wallet.id === props.filters.wallet)
            ? [{ value: props.filters.wallet, label: t.walletMissingStatus }] : []),
        ]} />
    </>}
  </div>;
}
