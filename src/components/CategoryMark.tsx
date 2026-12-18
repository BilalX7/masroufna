import {
  BookOpen, BriefcaseBusiness, Building2, BusFront, ChartNoAxesCombined, Droplets, Fuel, Gift, GraduationCap, HeartPulse, Home, Laptop, PiggyBank, Shapes,
  Shirt, ShoppingBasket, Sofa, UtensilsCrossed, Wallet, Wifi, Zap, type LucideIcon,
} from "lucide-react";
import { categories, type Category, type Language } from "../../shared/expenses.ts";
import { incomeCategoryLabels, type RecordedIncomeCategory } from "../../shared/income.ts";
import { cn } from "../lib/utils.ts";

const educationTint = "oklch(0.55 0.08 200)";
type DisplayCategory = Category | RecordedIncomeCategory;
const categoryLabels = { ...categories, ...incomeCategoryLabels };
const categoryAppearance: Record<DisplayCategory, { icon: LucideIcon; color: string }> = {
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
  "income-salary": { icon: BriefcaseBusiness, color: "oklch(0.45 0.07 172)" },
  "income-freelance": { icon: Laptop, color: "oklch(0.55 0.08 200)" },
  "income-business": { icon: Building2, color: "oklch(0.5 0.07 250)" },
  "income-rental": { icon: Home, color: "oklch(0.55 0.06 110)" },
  "income-gifts-support": { icon: Gift, color: "oklch(0.7 0.1 0)" },
  "income-investment": { icon: ChartNoAxesCombined, color: "oklch(0.62 0.1 150)" },
  "income-other": { icon: Shapes, color: "oklch(0.6 0.02 250)" },
  "income-uncategorized": { icon: Wallet, color: "oklch(0.6 0.02 250)" },
};

export function CategoryIcon({ category, className }: { category: DisplayCategory; className?: string }) {
  const { icon: Icon, color } = categoryAppearance[category];
  return <span className={cn("expense-category-icon size-6 shrink-0 rounded-lg", className)} style={{ color }} aria-hidden="true">
    <Icon className="size-2/3" strokeWidth={1.8} />
  </span>;
}

export function CategoryChip({ category, lang }: { category: DisplayCategory; lang: Language }) {
  const { color } = categoryAppearance[category];
  return <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium"
    style={{ backgroundColor: `color-mix(in oklab, ${color} 14%, transparent)`, color: `color-mix(in oklab, ${color} 70%, var(--foreground))` }}>
    <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />
    {categoryLabels[category][lang]}
  </span>;
}
