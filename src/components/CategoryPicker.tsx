import * as Select from "@radix-ui/react-select";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import { useId } from "react";
import { categories, type Category, type Language } from "../../shared/expenses.ts";
import { copy } from "../copy.ts";
import { CategoryIcon } from "./CategoryMark.tsx";

function CategoryLabel({ category, lang }: { category: Category; lang: Language }) {
  return <span className="flex min-w-0 items-center gap-2">
    <CategoryIcon category={category} />
    <span className="truncate">{categories[category][lang]}</span>
  </span>;
}

export function CategoryPicker({ lang, value, invalid, onChange }: {
  lang: Language;
  value: Category | "";
  invalid: boolean;
  onChange: (value: Category) => void;
}) {
  const id = useId();
  const t = copy[lang];

  return <div className="grid min-w-0 gap-1.5">
    <label htmlFor={id} className="text-sm font-semibold">{t.category}</label>
    <Select.Root value={value} dir={lang === "ar" ? "rtl" : "ltr"} required onValueChange={selection => {
      if (Object.hasOwn(categories, selection)) onChange(selection as Category);
    }}>
      <Select.Trigger id={id} aria-invalid={invalid || undefined} className="expense-category-trigger flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-input bg-card px-3 py-2 text-start text-base aria-invalid:border-destructive data-[placeholder]:text-muted-foreground">
        <Select.Value placeholder={t.chooseCategory}>{value && <CategoryLabel category={value} lang={lang} />}</Select.Value>
        <Select.Icon asChild><ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" /></Select.Icon>
      </Select.Trigger>
      {/* Keep the menu inside the native dialog's top layer. */}
      <Select.Content position="popper" sideOffset={4} collisionPadding={12} className="expense-category-menu z-50 overflow-hidden rounded-xl border border-border bg-card text-sm text-foreground shadow-xl">
        <Select.ScrollUpButton className="flex justify-center py-1 text-muted-foreground"><ChevronUp size={16} aria-hidden="true" /></Select.ScrollUpButton>
        <Select.Viewport className="p-1">
          {(Object.keys(categories) as Category[]).map(category => <Select.Item key={category} value={category} textValue={categories[category][lang]}
            className="relative flex min-h-10 cursor-pointer items-center rounded-lg py-1.5 ps-2 pe-8 outline-none data-highlighted:bg-muted">
            <Select.ItemText><CategoryLabel category={category} lang={lang} /></Select.ItemText>
            <Select.ItemIndicator className="absolute end-2 grid place-items-center text-primary"><Check size={16} aria-hidden="true" /></Select.ItemIndicator>
          </Select.Item>)}
        </Select.Viewport>
        <Select.ScrollDownButton className="flex justify-center py-1 text-muted-foreground"><ChevronDown size={16} aria-hidden="true" /></Select.ScrollDownButton>
      </Select.Content>
    </Select.Root>
  </div>;
}
