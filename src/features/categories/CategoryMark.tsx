import {
  Baby, BookOpen, BriefcaseBusiness, Building2, BusFront, Car, ChartNoAxesCombined, Coffee, Droplets, Dumbbell, Fuel, Gift, GraduationCap, HeartPulse, Home, Laptop, PawPrint, PiggyBank, Plane, Shapes,
  Shirt, ShoppingBasket, Sofa, UtensilsCrossed, Wallet, Wifi, Wrench, Zap, type LucideIcon,
} from "lucide-react";
import { categories, type StarterExpenseCategory, type Language } from "../../../shared/expenses.ts";
import { incomeCategoryLabels, type KnownIncomeCategoryLabel } from "../../../shared/income.ts";
import { catalogCategoryName, type CatalogCategory, type CategoryIconName } from "../../../shared/categories.ts";
import { cn } from "../../lib/utils.ts";
import { copy } from "../../i18n/copy.ts";
import { useWorkspaceCategories } from "./WorkspaceCategories.tsx";

type KnownCategoryLabel = StarterExpenseCategory | KnownIncomeCategoryLabel;
type DisplayCategory = string | CatalogCategory;
const categoryLabels = { ...categories, ...incomeCategoryLabels };
export const catalogIcons: Record<CategoryIconName, LucideIcon> = {
  Baby, BookOpen, BriefcaseBusiness, Building2, BusFront, Car, ChartNoAxesCombined, Coffee, Droplets, Dumbbell, Fuel, Gift, GraduationCap, HeartPulse, Home, Laptop,
  PawPrint, PiggyBank, Plane, Shapes, Shirt, ShoppingBasket, Sofa, UtensilsCrossed, Wallet, Wifi, Wrench, Zap,
};
const categoryAppearance: Record<KnownCategoryLabel, { icon: LucideIcon; color: string }> = {
  electricity: { icon: Zap, color: "var(--cat-3)" },
  water: { icon: Droplets, color: "var(--cat-4)" },
  internet: { icon: Wifi, color: "var(--cat-5)" },
  rent: { icon: Home, color: "var(--cat-2)" },
  "school-fees": { icon: GraduationCap, color: "var(--cat-8)" },
  "school-bus": { icon: BusFront, color: "var(--cat-8)" },
  tutoring: { icon: BookOpen, color: "var(--cat-8)" },
  fuel: { icon: Fuel, color: "var(--cat-6)" },
  groceries: { icon: ShoppingBasket, color: "var(--cat-1)" },
  "eating-out": { icon: UtensilsCrossed, color: "var(--cat-9)" },
  health: { icon: HeartPulse, color: "var(--cat-7)" },
  education: { icon: GraduationCap, color: "var(--cat-8)" },
  clothing: { icon: Shirt, color: "var(--cat-10)" },
  home: { icon: Sofa, color: "var(--cat-11)" },
  family: { icon: Gift, color: "var(--cat-12)" },
  savings: { icon: PiggyBank, color: "var(--cat-13)" },
  other: { icon: Shapes, color: "var(--cat-14)" },
  "income-salary": { icon: BriefcaseBusiness, color: "var(--cat-13)" },
  "income-freelance": { icon: Laptop, color: "var(--cat-8)" },
  "income-business": { icon: Building2, color: "var(--cat-2)" },
  "income-rental": { icon: Home, color: "var(--cat-11)" },
  "income-gifts-support": { icon: Gift, color: "var(--cat-12)" },
  "income-investment": { icon: ChartNoAxesCombined, color: "var(--cat-1)" },
  "income-other": { icon: Shapes, color: "var(--cat-14)" },
  "income-uncategorized": { icon: Wallet, color: "var(--cat-14)" },
};

export function categoryName(category: DisplayCategory, lang: Language) {
  if (typeof category !== "string") return catalogCategoryName(category, lang);
  return Object.hasOwn(categoryLabels, category) ? categoryLabels[category as KnownCategoryLabel][lang] : copy[lang].categoryUnavailable;
}

export function useCategoryResolver() {
  const { data } = useWorkspaceCategories();
  return (category: DisplayCategory) => typeof category === "string" ? data?.categories.find(entry => entry.id === category) ?? category : category;
}

function appearance(category: DisplayCategory) {
  if (typeof category !== "string") return { icon: catalogIcons[category.icon] ?? Shapes, color: `var(--${category.color})` };
  return Object.hasOwn(categoryAppearance, category) ? categoryAppearance[category as KnownCategoryLabel] : { icon: Shapes, color: "var(--cat-14)" };
}

export function CategoryGlyph({ icon: Icon, color, className, size = "sm" }: { icon: LucideIcon; color: string; className?: string; size?: "sm" | "md" }) {
  return <span className={cn("expense-category-icon shrink-0", size === "md" ? "size-11 rounded-2xl" : "size-6 rounded-lg", className)} style={{ color }} aria-hidden="true">
    <Icon className={size === "md" ? "size-5" : "size-2/3"} strokeWidth={1.8} />
  </span>;
}

export function CategoryIcon({ category, className, size }: { category: DisplayCategory; className?: string; size?: "sm" | "md" }) {
  const resolve = useCategoryResolver();
  return <CategoryGlyph {...appearance(resolve(category))} className={className} size={size} />;
}

export function CategoryLabel({ category, lang }: { category: DisplayCategory; lang: Language }) {
  const resolve = useCategoryResolver();
  const current = resolve(category);
  return <span className="inline-flex min-w-0 items-center gap-2"><CategoryIcon category={current} /><span dir="auto" className="[overflow-wrap:anywhere]">{categoryName(current, lang)}</span></span>;
}

export function CategoryChip({ category, lang, showIcon = false }: { category: DisplayCategory; lang: Language; showIcon?: boolean }) {
  const resolve = useCategoryResolver();
  const current = resolve(category);
  const { color, icon: Icon } = appearance(current);
  return <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium"
    style={{ backgroundColor: `color-mix(in oklab, ${color} 14%, transparent)`, color: `color-mix(in oklab, ${color} 70%, var(--foreground))` }}>
    {showIcon ? <Icon className="size-3.5 shrink-0" strokeWidth={1.8} style={{ color }} aria-hidden="true" /> :
      <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />}
    <span dir="auto" className="[overflow-wrap:anywhere]">{categoryName(current, lang)}</span>
  </span>;
}
