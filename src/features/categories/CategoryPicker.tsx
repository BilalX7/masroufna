import { Check, ChevronDown, Plus } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import type { Language } from "../../../shared/expenses.ts";
import { assignableCatalogCategories, searchCatalogCategories, type CatalogCategory } from "../../../shared/categories.ts";
import { incomeCategoryLabels, uncategorizedIncomeCategory } from "../../../shared/income.ts";
import type { TransactionType } from "../../../shared/transactions.ts";
import { copy, errorMessage } from "../../i18n/copy.ts";
import { CategoryIcon, categoryName } from "./CategoryMark.tsx";
import { useWorkspaceCategories } from "./WorkspaceCategories.tsx";
import { Button, Input } from "../../components/ui.tsx";

type Choice = { id: string; label: string; type: TransactionType | null; category: CatalogCategory | string | null };

export function CategoryPicker({ lang, type, value, invalid = false, onChange, historical = false, retainedId, disabled = false, onCreate }: {
  lang: Language; type: TransactionType | "all"; value: string; invalid?: boolean; onChange: (value: string) => void; historical?: boolean; retainedId?: string; disabled?: boolean; onCreate?: (trigger: HTMLButtonElement) => void;
}) {
  const t = copy[lang];
  const { data, error, refresh } = useWorkspaceCategories();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [highlighted, setHighlighted] = useState(0);
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const available = historical
    ? (data?.categories ?? []).filter(category => type === "all" || category.type === type)
    : type === "all" ? [] : assignableCatalogCategories(data, type, retainedId);
  const includeUncategorized = historical && type !== "expense";
  const typeLabel = { income: t.income, expense: t.expenses };

  function choices(query: string): Choice[] {
    const result: Choice[] = searchCatalogCategories(available, query, lang).map(category => ({
      id: category.id, label: `${categoryName(category, lang)}${!historical && category.archived ? ` · ${t.archivedCategories}` : ""}`, type: category.type, category,
    }));
    const legacyLabels = incomeCategoryLabels[uncategorizedIncomeCategory];
    if (includeUncategorized && Object.values(legacyLabels).some(name => name.toLowerCase().includes(query.trim().toLowerCase()))) {
      result.push({ id: uncategorizedIncomeCategory, label: legacyLabels[lang], type: "income", category: uncategorizedIncomeCategory });
    }
    if (type === "all") result.sort((a, b) => Number(a.type === "expense") - Number(b.type === "expense"));
    if (historical && !query.trim()) result.unshift({ id: "", label: t.historyAllCategories, type: null, category: null });
    return result;
  }

  const selected = choices("").find(choice => choice.id === value);
  const selectedLabel = selected
    ? `${selected.label}${type === "all" && selected.type ? ` · ${typeLabel[selected.type]}` : ""}`
    : data ? t.chooseCategory : t.loading;
  const visible = choices(search);

  useEffect(() => {
    if (!open) return;
    const dismissOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !container.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", dismissOutside);
    return () => document.removeEventListener("pointerdown", dismissOutside);
  }, [open]);

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  function choose(category: string) {
    onChange(category);
    close();
  }


  function keys(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      event.preventDefault(); event.stopPropagation(); close();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = Math.max(0, Math.min(visible.length - 1, highlighted + (event.key === "ArrowDown" ? 1 : -1)));
      setHighlighted(next);
      document.getElementById(`${id}-option-${next}`)?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (visible[highlighted]) choose(visible[highlighted].id);
    }
  }

  function renderChoice(choice: Choice) {
    const index = visible.indexOf(choice);
    return <button key={choice.id} type="button" role="option" aria-selected={choice.id === value} id={`${id}-option-${index}`} tabIndex={-1}
      onClick={() => choose(choice.id)} className={`flex min-h-10 w-full items-center gap-2 rounded-lg p-2 text-start text-sm hover:bg-muted ${highlighted === index ? "bg-muted" : ""}`}>
      {choice.category && <CategoryIcon category={choice.category} />}
      <span dir="auto" className="min-w-0 flex-1 [overflow-wrap:anywhere]">{choice.label}</span>
      {choice.id === value && <Check size={16} className="shrink-0 text-primary" aria-hidden="true" />}
    </button>;
  }

  return <div ref={container} className="relative grid min-w-0 gap-1.5" onBlur={event => {
    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }}>
    {!historical && <div className="flex flex-wrap items-center justify-between gap-x-2">
      <label htmlFor={id} className="text-sm font-semibold">{t.category}</label>
      {onCreate && <Button variant="ghost" className="min-h-11 rounded-full px-2 py-1 text-sm text-primary motion-safe:transition-transform motion-safe:active:scale-95" aria-haspopup="dialog" disabled={disabled || !data}
        onClick={event => { setOpen(false); onCreate(trigger.current ?? event.currentTarget); }}><Plus size={16} strokeWidth={1.8} aria-hidden="true" />{t.addCategory}</Button>}
    </div>}
    <button ref={trigger} type="button" id={id} aria-label={`${t.category} · ${selectedLabel}`} aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? `${id}-options` : undefined}
      aria-invalid={invalid || undefined} disabled={!data || disabled} onClick={() => { if (!open) refresh(); setSearch(""); setHighlighted(0); setOpen(!open); }}
      className={`flex min-h-11 w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-input bg-card px-3 py-2 text-start text-base aria-invalid:border-destructive ${historical ? "history-filter-control" : "expense-category-trigger"}`}>
      {selected ? <span className="flex min-w-0 items-center gap-2">{selected.category && <CategoryIcon category={selected.category} />}
        <span dir="auto" className="truncate">{selectedLabel}</span></span> :
        <span className="text-muted-foreground">{selectedLabel}</span>}
      <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    </button>
    {open && <div className={`grid gap-2 rounded-xl border border-border bg-card p-2 shadow-md ${historical ? "absolute inset-x-0 top-full z-20 mt-1 min-w-0" : ""}`}>
      <Input autoFocus type="search" role="combobox" aria-label={t.categorySearch} aria-expanded="true" aria-controls={`${id}-options`} aria-activedescendant={visible[highlighted] ? `${id}-option-${highlighted}` : undefined} placeholder={t.categorySearch} value={search}
        onKeyDown={keys} onChange={event => { setSearch(event.target.value); setHighlighted(0); }} />
      <div role="listbox" id={`${id}-options`} aria-label={t.category} className="grid max-h-48 gap-1 overflow-y-auto">
        {type !== "all" ? visible.map(renderChoice) : <>
          {visible.filter(choice => choice.type === null).map(renderChoice)}
          {(["income", "expense"] as const).map(group => {
            const options = visible.filter(choice => choice.type === group);
            return options.length > 0 && <div key={group} role="group" aria-label={typeLabel[group]} className="grid gap-1">
              <p className="px-2 py-1 text-xs font-semibold text-muted-foreground">{typeLabel[group]}</p>
              {options.map(renderChoice)}
            </div>;
          })}
        </>}
      </div>
      {visible.length === 0 && <p role="status" className="p-2 text-sm text-muted-foreground">{t.categoriesNoMatches}</p>}
    </div>}
    {error != null && <div className="flex flex-wrap items-center gap-2 text-sm"><p role="alert" className="text-destructive">{errorMessage(error, lang)}</p><Button variant="outline" className="rounded-full" onClick={refresh}>{t.retry}</Button></div>}
  </div>;
}
