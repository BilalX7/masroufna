import * as Select from "@radix-ui/react-select";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import type { StarterExpenseCategory, Language } from "../../shared/expenses.ts";
import { activeCatalogCategories, searchCatalogCategories } from "../../shared/categories.ts";
import type { IncomeCategory } from "../../shared/income.ts";
import { copy, errorMessage } from "../copy.ts";
import { CategoryIcon, categoryName } from "./CategoryMark.tsx";
import { useWorkspaceCategories } from "../WorkspaceCategories.tsx";
import { Button, Input } from "./ui.tsx";

type PickerCategory = StarterExpenseCategory | IncomeCategory;

function CategoryLabel({ category, label }: { category: PickerCategory; label: string }) {
  return <span className="flex min-w-0 items-center gap-2">
    <CategoryIcon category={category} />
    <span className="truncate">{label}</span>
  </span>;
}

export function CategoryPicker<T extends PickerCategory>({ lang, value, invalid, onChange, options }: {
  lang: Language;
  value: T | "";
  invalid: boolean;
  onChange: (value: T) => void;
  options: Record<T, Record<Language, string>>;
}) {
  const id = useId();
  const t = copy[lang];

  return <div className="grid min-w-0 gap-1.5">
    <label htmlFor={id} className="text-sm font-semibold">{t.category}</label>
    <Select.Root value={value} dir={lang === "ar" ? "rtl" : "ltr"} required onValueChange={selection => {
      if (Object.hasOwn(options, selection)) onChange(selection as T);
    }}>
      <Select.Trigger id={id} aria-invalid={invalid || undefined} className="expense-category-trigger flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-input bg-card px-3 py-2 text-start text-base aria-invalid:border-destructive data-[placeholder]:text-muted-foreground">
        <Select.Value placeholder={t.chooseCategory}>{value && <CategoryLabel category={value} label={options[value][lang]} />}</Select.Value>
        <Select.Icon asChild><ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" /></Select.Icon>
      </Select.Trigger>
      {/* Keep the menu inside the native dialog's top layer. */}
      <Select.Content position="popper" sideOffset={4} collisionPadding={12} className="expense-category-menu z-50 overflow-hidden rounded-xl border border-border bg-card text-sm text-foreground shadow-xl">
        <Select.ScrollUpButton className="flex justify-center py-1 text-muted-foreground"><ChevronUp size={16} aria-hidden="true" /></Select.ScrollUpButton>
        <Select.Viewport className="p-1">
          {(Object.keys(options) as T[]).map(category => <Select.Item key={category} value={category} textValue={options[category][lang]}
            className="relative flex min-h-10 cursor-pointer items-center rounded-lg py-1.5 ps-2 pe-8 outline-none data-highlighted:bg-muted">
            <Select.ItemText><CategoryLabel category={category} label={options[category][lang]} /></Select.ItemText>
            <Select.ItemIndicator className="absolute end-2 grid place-items-center text-primary"><Check size={16} aria-hidden="true" /></Select.ItemIndicator>
          </Select.Item>)}
        </Select.Viewport>
        <Select.ScrollDownButton className="flex justify-center py-1 text-muted-foreground"><ChevronDown size={16} aria-hidden="true" /></Select.ScrollDownButton>
      </Select.Content>
    </Select.Root>
  </div>;
}

export function ExpenseCategoryPicker({ lang, value, invalid, onChange }: { lang: Language; value: string; invalid: boolean; onChange: (value: string) => void }) {
  const t = copy[lang];
  const { data, error, refresh } = useWorkspaceCategories();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [highlighted, setHighlighted] = useState(0);
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const available = activeCatalogCategories(data, "expense");
  const selected = available.find(category => category.id === value);
  const visible = searchCatalogCategories(available, search, lang);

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

  return <div ref={container} className="grid min-w-0 gap-1.5" onBlur={event => {
    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }}>
    <label htmlFor={id} className="text-sm font-semibold">{t.category}</label>
    <button ref={trigger} type="button" id={id} aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? `${id}-options` : undefined}
      aria-invalid={invalid || undefined} disabled={!data} onClick={() => { if (!open) refresh(); setSearch(""); setHighlighted(0); setOpen(!open); }}
      className="expense-category-trigger flex min-h-11 w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-input bg-card px-3 py-2 text-start text-base aria-invalid:border-destructive">
      {selected ? <span className="flex min-w-0 items-center gap-2"><CategoryIcon category={selected} /><span dir="auto" className="truncate">{categoryName(selected, lang)}</span></span> :
        <span className="text-muted-foreground">{data ? t.chooseCategory : t.loading}</span>}
      <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    </button>
    {open && <div className="grid gap-2 rounded-xl border border-border bg-card p-2 shadow-md">
      <Input autoFocus type="search" role="combobox" aria-label={t.categorySearch} aria-expanded="true" aria-controls={`${id}-options`} aria-activedescendant={visible[highlighted] ? `${id}-option-${highlighted}` : undefined} placeholder={t.categorySearch} value={search}
        onKeyDown={keys} onChange={event => { setSearch(event.target.value); setHighlighted(0); }} />
      <ul role="listbox" id={`${id}-options`} aria-label={t.category} className="grid max-h-48 gap-1 overflow-y-auto">
        {visible.map((category, index) => <li key={category.id} role="presentation">
          <button type="button" role="option" aria-selected={category.id === value} id={`${id}-option-${index}`} tabIndex={-1} onClick={() => choose(category.id)}
            className={`flex min-h-10 w-full items-center gap-2 rounded-lg p-2 text-start text-sm hover:bg-muted ${highlighted === index ? "bg-muted" : ""}`}>
            <CategoryIcon category={category} /><span dir="auto" className="min-w-0 flex-1 [overflow-wrap:anywhere]">{categoryName(category, lang)}</span>
            {category.id === value && <Check size={16} className="shrink-0 text-primary" aria-hidden="true" />}
          </button>
        </li>)}
      </ul>
      {visible.length === 0 && <p role="status" className="p-2 text-sm text-muted-foreground">{t.categoriesNoMatches}</p>}
    </div>}
    {error != null && <div className="flex flex-wrap items-center gap-2 text-sm"><p role="alert" className="text-destructive">{errorMessage(error, lang)}</p><Button variant="outline" className="rounded-full" onClick={refresh}>{t.retry}</Button></div>}
  </div>;
}
