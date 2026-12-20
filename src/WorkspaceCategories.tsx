import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { CatalogCategory, CategoryCatalog } from "../shared/categories.ts";
import { api, failureCode } from "./api.ts";

type CatalogState = {
  data: CategoryCatalog | null;
  error: unknown;
  refresh: () => void;
  categoryCreated: (category: CatalogCategory) => void;
};

const WorkspaceCategories = createContext<CatalogState>({ data: null, error: null, refresh: () => {}, categoryCreated: () => {} });

export function WorkspaceCategoriesProvider({ children, refreshKey }: { children: ReactNode; refreshKey: string }) {
  const [data, setData] = useState<CategoryCatalog | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  function refresh() {
    setError(null);
    setAttempt(previous => previous + 1);
  }

  useEffect(() => {
    const request = new AbortController();
    api.categories(request.signal).then(value => {
      if (!request.signal.aborted) { setData(value); setError(null); }
    }, failure => {
      if (!request.signal.aborted) setError(failureCode(failure));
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

  return <WorkspaceCategories.Provider value={{ data, error, refresh, categoryCreated }}>{children}</WorkspaceCategories.Provider>;
}

export function useWorkspaceCategories() {
  return useContext(WorkspaceCategories);
}
