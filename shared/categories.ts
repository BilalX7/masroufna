import type { TransactionType } from "./transactions.ts";

export const categoriesPath = "/api/categories";

export type CatalogCategory = {
  id: string;
  type: TransactionType;
  nameEn: string | null;
  nameAr: string | null;
  icon: string;
  color: `cat-${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14}`;
  archived: boolean;
  associationCount: number;
};

export type CategoryCatalog = { categories: CatalogCategory[] };
