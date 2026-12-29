import type { TransactionType } from "./transactions.ts";
import type { Language } from "./expenses.ts";

export const categoriesPath = "/api/categories";
export const isCategoriesPath = (path: string) => path === categoriesPath || path.startsWith(`${categoriesPath}/`);

export const categoryIcons = ["Baby", "BookOpen", "BriefcaseBusiness", "Building2", "BusFront", "Car", "ChartNoAxesCombined", "Coffee", "Droplets", "Dumbbell", "Fuel", "Gift", "GraduationCap", "HeartPulse", "Home", "Laptop", "PawPrint", "PiggyBank", "Plane", "Shapes", "Shirt", "ShoppingBasket", "Sofa", "UtensilsCrossed", "Wallet", "Wifi", "Wrench", "Zap"] as const;
export const categoryColors = ["cat-1", "cat-2", "cat-3", "cat-4", "cat-5", "cat-6", "cat-7", "cat-8", "cat-9", "cat-10", "cat-11", "cat-12", "cat-13", "cat-14"] as const;
export type CategoryIconName = typeof categoryIcons[number];
export type CategoryColor = typeof categoryColors[number];
export type CategoryDeletionBlock = "category-current-reference" | "category-correction-reference" | "category-last-active" | "category-budget-reference";

export type CatalogCategory = {
  id: string;
  type: TransactionType;
  nameEn: string | null;
  nameAr: string | null;
  icon: CategoryIconName;
  color: CategoryColor;
  archived: boolean;
  associationCount: number;
  deletionBlock: CategoryDeletionBlock | null;
};

export type CategoryCatalog = { categories: CatalogCategory[] };
export type CategoryPresentationInput = Pick<CatalogCategory, "nameEn" | "nameAr" | "icon" | "color">;
export type CategoryInput = CategoryPresentationInput & Pick<CatalogCategory, "type">;

export function catalogCategoryName(category: CatalogCategory, lang: Language) {
  return (lang === "ar" ? category.nameAr || category.nameEn : category.nameEn || category.nameAr) ?? "";
}

export function activeCatalogCategories(catalog: CategoryCatalog | null, type: TransactionType) {
  return assignableCatalogCategories(catalog, type);
}

export function assignableCatalogCategories(catalog: CategoryCatalog | null, type: TransactionType, retainedId?: string) {
  return catalog?.categories.filter(category => category.type === type && (!category.archived || category.id === retainedId)) ?? [];
}

export function searchCatalogCategories(categories: CatalogCategory[], query: string, lang: Language) {
  const search = query.trim().toLowerCase();
  return categories.filter(category => [category.nameEn, category.nameAr].some(name => name?.toLowerCase().includes(search)))
    .sort((a, b) => catalogCategoryName(a, lang).localeCompare(catalogCategoryName(b, lang), lang));
}
