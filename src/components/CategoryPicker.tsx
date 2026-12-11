import * as Select from "@radix-ui/react-select";
import {
  BookOpen, BusFront, Check, ChevronDown, ChevronUp, Droplets, Fuel, Gift, GraduationCap,
  HeartPulse, Home, PiggyBank, Shapes, Shirt, ShoppingBasket, Sofa, UtensilsCrossed, Wifi, Zap,
  type LucideIcon,
} from "lucide-react";
import { useId } from "react";
import { categories, type Category, type Language } from "../../shared/expenses.ts";
import { copy } from "../copy.ts";

const educationTint = "oklch(0.55 0.08 200)";
const categoryAppearance: Record<Category, { icon: LucideIcon; color: string }> = {
  electricity: { icon: Zap, color: "oklch(0.75 0.13 85)" },
  water: { icon: Droplets, color: "oklch(0.65 0.09 225)" },
  internet: { icon: Wifi, color: "oklch(0.58 0.1 290)" },
  rent: { icon: Home, color: "oklch(0.5 0.07 250)" },
  "school-fees": { icon: GraduationCap, color: educationTint },
  "school-bus": { icon: BusFront, color: educationTint },
  tutoring: { icon: BookOpen, color: educationTint },
  fuel: { icon: Fuel, color: "oklch(0.64 0.12 45)" },
  groceries: { icon: ShoppingBasket, color: "oklch(0.62 0.1 150)" },
  "eating-out": { icon: UtensilsCrossed, color: "oklch(0.68 0.12 60)" },
  health: { icon: HeartPulse, color: "oklch(0.63 0.12 15)" },
  education: { icon: GraduationCap, color: educationTint },
  clothing: { icon: Shirt, color: "oklch(0.6 0.11 330)" },
  home: { icon: Sofa, color: "oklch(0.55 0.06 110)" },
  family: { icon: Gift, color: "oklch(0.7 0.1 0)" },
  savings: { icon: PiggyBank, color: "oklch(0.45 0.07 172)" },
  other: { icon: Shapes, color: "oklch(0.6 0.02 250)" },
};

function CategoryLabel({ category, lang }: { category: Category; lang: Language }) {
  const { icon: Icon, color } = categoryAppearance[category];
  return <span className="flex min-w-0 items-center gap-2">
    <span className="expense-category-icon shrink-0" style={{ color }} aria-hidden="true"><Icon size={16} strokeWidth={1.8} /></span>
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
