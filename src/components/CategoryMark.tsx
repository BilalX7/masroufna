import {
  BookOpen, BriefcaseBusiness, Building2, BusFront, ChartNoAxesCombined, Droplets, Fuel, Gift, GraduationCap, HeartPulse, Home, Laptop, PiggyBank, Shapes,
  Shirt, ShoppingBasket, Sofa, UtensilsCrossed, Wallet, Wifi, Zap, type LucideIcon,
} from "lucide-react";
import { categories, type Category, type Language } from "../../shared/expenses.ts";
import { incomeCategoryLabels, type RecordedIncomeCategory } from "../../shared/income.ts";
import type { CatalogCategory } from "../../shared/categories.ts";
import { cn } from "../lib/utils.ts";

type DisplayCategory = Category | RecordedIncomeCategory;
const categoryLabels = { ...categories, ...incomeCategoryLabels };
const catalogIcons: Record<string, LucideIcon> = {
  BookOpen, BriefcaseBusiness, Building2, BusFront, ChartNoAxesCombined, Droplets, Fuel, Gift, GraduationCap, HeartPulse, Home, Laptop,
  PiggyBank, Shapes, Shirt, ShoppingBasket, Sofa, UtensilsCrossed, Wallet, Wifi, Zap,
};
const categoryAppearance: Record<DisplayCategory, { icon: LucideIcon; color: string }> = {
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

export function categoryName(category: DisplayCategory | CatalogCategory, lang: Language) {
  if (typeof category !== "string") return (lang === "ar" ? category.nameAr || category.nameEn : category.nameEn || category.nameAr) ?? "";
  return categoryLabels[category][lang];
}

export function CategoryIcon({ category, className, size = "sm" }: { category: DisplayCategory | CatalogCategory; className?: string; size?: "sm" | "md" }) {
  const { icon: Icon, color } = typeof category === "string" ? categoryAppearance[category] : {
    icon: Object.hasOwn(catalogIcons, category.icon) ? catalogIcons[category.icon] : Shapes, color: `var(--${category.color})`,
  };
  return <span className={cn("expense-category-icon shrink-0", size === "md" ? "size-11 rounded-2xl" : "size-6 rounded-lg", className)} style={{ color }} aria-hidden="true">
    <Icon className={size === "md" ? "size-5" : "size-2/3"} strokeWidth={1.8} />
  </span>;
}

export function CategoryChip({ category, lang }: { category: DisplayCategory; lang: Language }) {
  const { color } = categoryAppearance[category];
  return <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium"
    style={{ backgroundColor: `color-mix(in oklab, ${color} 14%, transparent)`, color: `color-mix(in oklab, ${color} 70%, var(--foreground))` }}>
    <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />
    {categoryName(category, lang)}
  </span>;
}
