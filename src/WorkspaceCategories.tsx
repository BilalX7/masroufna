import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { CatalogCategory, CategoryCatalog } from "../shared/categories.ts";
import { api, failureCode } from "./api.ts";

type CatalogState = {
  data: CategoryCatalog | null;
  error: unknown;
  loading: boolean;
  refresh: () => void;
  categoryCreated: (category: CatalogCategory) => void;
};

const WorkspaceCategories = createContext<CatalogState>({ data: null, error: null, loading: true, refresh: () => {}, categoryCreated: () => {} });

export function WorkspaceCategoriesProvider({ children, refreshKey }: { children: ReactNode; refreshKey: string }) {
  const [data, setData] = useState<CategoryCatalog | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  function refresh() {
    setError(null);
    setLoading(true);
    setAttempt(previous => previous + 1);
  }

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
  }, []);

  function categoryCreated(category: CatalogCategory) {
    setData(current => current && { categories: [...current.categories.filter(entry => entry.id !== category.id), category] });
    refresh();
  }

  return <WorkspaceCategories.Provider value={{ data, error, loading, refresh, categoryCreated }}>{children}</WorkspaceCategories.Provider>;
}

export function useWorkspaceCategories() {
  return useContext(WorkspaceCategories);
}
