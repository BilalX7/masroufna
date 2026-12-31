import { useRef, useState } from "react";
import type { Language } from "../../../shared/expenses.ts";
import type { TransactionType } from "../../../shared/transactions.ts";
import { CategoryForm } from "./CategoryForm.tsx";
import { useWorkspaceCategories } from "./WorkspaceCategories.tsx";

export function useQuickCategoryCreation(lang: Language, type: TransactionType, onSelect: (id: string) => void) {
  const { canCreateCategory, categorySaved } = useWorkspaceCategories();
  const [creating, setCreating] = useState(false);
  const returnFocus = useRef<HTMLButtonElement | null>(null);

  function close() {
    setCreating(false);
    requestAnimationFrame(() => { if (returnFocus.current?.isConnected) returnFocus.current.focus(); });
  }

  return {
    creating,
    open: canCreateCategory ? (trigger: HTMLButtonElement) => { returnFocus.current = trigger; setCreating(true); } : undefined,
    dialog: creating ? <CategoryForm lang={lang} type={type} onClose={close} onSaved={category => {
      categorySaved(category);
      onSelect(category.id);
      close();
    }} /> : null,
  };
}
