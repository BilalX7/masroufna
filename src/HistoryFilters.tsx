import { ChevronDown, Search } from "lucide-react";
import { categories, expenseNoteMaxLength, type ExpenseHistoryFilters, type Language } from "../shared/expenses.ts";
import { incomeCategoryLabels, incomeNoteMaxLength } from "../shared/income.ts";
import type { IncomeHistoryFilters } from "../shared/transactions.ts";
import { Input, Select } from "./components/ui.tsx";
import { copy, parentName, readableDate } from "./copy.ts";
import type { HistoryOptions } from "./useHistory.ts";

type Selection = { value: string; label: string };

function Filter({ label, all, value, options, onChange, monthLanguage }: {
  label: string; all: string; value: string; options: Selection[]; onChange: (value: string) => void; monthLanguage?: Language;
}) {
  return <div className="relative min-w-0">
    <Select aria-label={label} value={value} onChange={event => onChange(event.target.value)}
      dir={monthLanguage && value ? "ltr" : undefined}
      className={`history-filter-control appearance-none ${monthLanguage && value ? monthLanguage === "ar" ? "money ps-9 pe-3 text-end" : "money pe-9" : "pe-9"}`}>
      <option value="" dir={monthLanguage === "ar" ? "rtl" : undefined}>{all}</option>
      {options.map(option => <option key={option.value} value={option.value} dir={monthLanguage ? "ltr" : undefined}>{option.label}</option>)}
    </Select>
    <ChevronDown strokeWidth={1.8} className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
  </div>;
}

type FilterProps = { lang: Language; options: HistoryOptions } & (
  { type: "expense"; filters: ExpenseHistoryFilters; onChange: (field: keyof ExpenseHistoryFilters, value: string) => void } |
  { type: "income"; filters: IncomeHistoryFilters; onChange: (field: keyof IncomeHistoryFilters, value: string) => void }
);

export function HistoryFilters(props: FilterProps) {
  const { lang, filters, options, onChange, type } = props;
  const t = copy[lang];
  const months = [...new Set([...(filters.month ? [filters.month] : []), ...options.months])].sort().reverse();
  const labels = type === "expense" ? categories : incomeCategoryLabels;
  return <div className={`history-card grid min-w-0 grid-cols-1 gap-2 p-3 sm:grid-cols-2 ${type === "expense" ? "lg:grid-cols-5" : "lg:grid-cols-4"}`}>
    <div className="relative min-w-0 sm:col-span-2 lg:col-span-1">
      <Search strokeWidth={1.8} className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <Input type="search" aria-label={t.historySearch} placeholder={t.historySearch} value={filters.note}
        maxLength={type === "expense" ? expenseNoteMaxLength : incomeNoteMaxLength} onChange={event => onChange("note", event.target.value)} className="history-filter-control ps-9" />
    </div>
    <Filter label={t.category} all={t.historyAllCategories} value={filters.category} onChange={value => onChange("category", value)}
      options={Object.entries(labels).map(([value, names]) => ({ value, label: names[lang] }))} />
    <Filter label={type === "expense" ? t.month : t.incomeMonth} all={t.historyAllMonths} value={filters.month} monthLanguage={lang} onChange={value => onChange("month", value)}
      options={months.map(value => ({ value, label: readableDate(value, lang, true) }))} />
    <Filter label={t.recorder} all={t.historyAllRecorders} value={filters.recorder} onChange={value => onChange("recorder", value)}
      options={options.recorders.map(person => ({ value: person.id, label: parentName(person, lang) }))} />
    {props.type === "expense" && <Filter label={t.expenseStatus} all={t.historyAllStatuses} value={props.filters.status} onChange={value => props.onChange("status", value)}
      options={[{ value: "paid", label: t.paidStatus }, { value: "voided", label: t.voidedStatus }]} />}
  </div>;
}
