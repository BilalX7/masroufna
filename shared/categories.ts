import type { TransactionType } from "./transactions.ts";

export const categoriesPath = "/api/categories";

export const categoryIcons = ["Baby", "BookOpen", "BriefcaseBusiness", "Building2", "BusFront", "Car", "ChartNoAxesCombined", "Coffee", "Droplets", "Dumbbell", "Fuel", "Gift", "GraduationCap", "HeartPulse", "Home", "Laptop", "PawPrint", "PiggyBank", "Plane", "Shapes", "Shirt", "ShoppingBasket", "Sofa", "UtensilsCrossed", "Wallet", "Wifi", "Wrench", "Zap"] as const;
export const categoryColors = ["cat-1", "cat-2", "cat-3", "cat-4", "cat-5", "cat-6", "cat-7", "cat-8", "cat-9", "cat-10", "cat-11", "cat-12", "cat-13", "cat-14"] as const;
export type CategoryIconName = typeof categoryIcons[number];
export type CategoryColor = typeof categoryColors[number];

export type CatalogCategory = {
  id: string;
  type: TransactionType;
  nameEn: string | null;
  nameAr: string | null;
  icon: CategoryIconName;
  color: CategoryColor;
  archived: boolean;
  associationCount: number;
};

export type CategoryCatalog = { categories: CatalogCategory[] };
export type CategoryInput = Pick<CatalogCategory, "type" | "nameEn" | "nameAr" | "icon" | "color">;
