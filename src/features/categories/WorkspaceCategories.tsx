import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { CatalogCategory, CategoryCatalog, CategoryInput } from "../../../shared/categories.ts";
import { api, failureCode } from "../../lib/api.ts";

type CatalogState = {
  canCreateCategory: boolean;
  data: CategoryCatalog | null;
  error: unknown;
  loading: boolean;
  refresh: () => void;
  categorySaved: (category: CatalogCategory) => void;
  categoryDeleted: (id: string) => void;
  pendingSaveReview: { code: unknown; input: CategoryInput; id?: string } | null;
  setPendingSaveReview: (review: CatalogState["pendingSaveReview"]) => void;
};

const WorkspaceCategories = createContext<CatalogState>({ canCreateCategory: false, data: null, error: null, loading: true, refresh: () => {}, categorySaved: () => {}, categoryDeleted: () => {}, pendingSaveReview: null, setPendingSaveReview: () => {} });

export function WorkspaceCategoriesProvider({ children, refreshKey, canCreateCategory }: { children: ReactNode; refreshKey: string; canCreateCategory: boolean }) {
  const [data, setData] = useState<CategoryCatalog | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [pendingSaveReview, setPendingSaveReview] = useState<CatalogState["pendingSaveReview"]>(null);
  const refresh = useCallback(() => {
    setError(null);
    setLoading(true);
    setAttempt(previous => previous + 1);
  }, []);

  useEffect(() => {
    const request = new AbortController();
    setLoading(true);
    api.categories(request.signal).then(value => {
      if (!request.signal.aborted) { setData(value); setError(null); setLoading(false); }
    }, failure => {
      if (!request.signal.aborted) { setError(failureCode(failure)); setLoading(false); }
    });
    return () => request.abort();
  }, [attempt, refreshKey]);

  useEffect(() => {
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh]);

  function categorySaved(category: CatalogCategory) {
    setData(current => current && { categories: [...current.categories.filter(entry => entry.id !== category.id), category] });
    refresh();
  }

  function categoryDeleted(id: string) {
    setData(current => current && { categories: current.categories.filter(entry => entry.id !== id) });
    refresh();
  }

  return <WorkspaceCategories.Provider value={{ canCreateCategory, data, error, loading, refresh, categorySaved, categoryDeleted, pendingSaveReview, setPendingSaveReview }}>{children}</WorkspaceCategories.Provider>;
}

export function useWorkspaceCategories() {
  return useContext(WorkspaceCategories);
}
