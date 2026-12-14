import { ChevronDown, Search } from "lucide-react";
import { categories, expenseNoteMaxLength, type ExpenseHistoryFilters as Filters, type ExpenseHistoryPage, type Language } from "../shared/expenses.ts";
import { Input, Select } from "./components/ui.tsx";
import { copy, parentName, readableDate } from "./copy.ts";

type FilterOptions = Pick<ExpenseHistoryPage, "paymentMonths" | "recorders">;
type Selection = { value: string; label: string };

function Filter({ label, all, value, options, onChange }: {
  label: string; all: string; value: string; options: Selection[]; onChange: (value: string) => void;
}) {
  return <div className="relative min-w-0">
    <Select aria-label={label} value={value} onChange={event => onChange(event.target.value)}
      className="history-filter-control appearance-none pe-9">
      <option value="">{all}</option>
      {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </Select>
    <ChevronDown className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
  </div>;
}

export function ExpenseHistoryFilters({ lang, filters, options, onChange }: {
  lang: Language; filters: Filters; options: FilterOptions; onChange: (field: keyof Filters, value: string) => void;
}) {
  const t = copy[lang];
  const months = [...new Set([...(filters.month ? [filters.month] : []), ...options.paymentMonths])].sort().reverse();
  return <div className="history-card grid gap-2 p-3 sm:grid-cols-2 lg:grid-cols-5">
    <div className="relative min-w-0 sm:col-span-2 lg:col-span-1">
      <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <Input type="search" aria-label={t.historySearch} placeholder={t.historySearch} value={filters.note}
        maxLength={expenseNoteMaxLength} onChange={event => onChange("note", event.target.value)} className="history-filter-control ps-9" />
    </div>
    <Filter label={t.category} all={t.historyAllCategories} value={filters.category} onChange={value => onChange("category", value)}
      options={Object.entries(categories).map(([value, names]) => ({ value, label: names[lang] }))} />
    <Filter label={t.month} all={t.historyAllMonths} value={filters.month} onChange={value => onChange("month", value)}
      options={months.map(value => ({ value, label: readableDate(value, lang, true) }))} />
    <Filter label={t.recorder} all={t.historyAllRecorders} value={filters.recorder} onChange={value => onChange("recorder", value)}
      options={options.recorders.map(person => ({ value: person.id, label: parentName(person, lang) }))} />
    <Filter label={t.expenseStatus} all={t.historyAllStatuses} value={filters.status} onChange={value => onChange("status", value)}
      options={[{ value: "paid", label: t.paidStatus }, { value: "voided", label: t.voidedStatus }]} />
  </div>;
}
