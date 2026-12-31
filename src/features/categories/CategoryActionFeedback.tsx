import { useEffect, useRef, useState } from "react";
import type { CatalogCategory, CategoryPresentationInput } from "../../../shared/categories.ts";
import type { Language } from "../../../shared/expenses.ts";
import { api, failureCode } from "../../lib/api.ts";
import { ActionErrorDialog } from "../../components/ActionFeedback.tsx";
import { CategoryLabel } from "./CategoryMark.tsx";
import { Button } from "../../components/ui.tsx";
import { copy, errorMessage } from "../../i18n/copy.ts";

export function categoryWriteUncertain(code: unknown) {
  return !["request", "sign-in", "forbidden", "category-name", "category-name-taken", "category-icon", "category-color",
    "category-unavailable", "category-last-active", "category-current-reference", "category-correction-reference", "category-budget-reference"].includes(String(code));
}

export function sameCategoryPresentation(category: CatalogCategory, input: CategoryPresentationInput) {
  return category.nameEn === (input.nameEn?.trim() || null) && category.nameAr === (input.nameAr?.trim() || null)
    && category.icon === input.icon && category.color === input.color;
}

export function CategoryActionError({ lang, title, code, matches, usable, onUse, onDismiss, draft = false }: {
  lang: Language; title: string; code: unknown;
  matches: (category: CatalogCategory) => boolean;
  usable?: (category: CatalogCategory) => boolean;
  onUse?: (category: CatalogCategory) => void;
  onDismiss: (reviewed: boolean) => void;
  draft?: boolean;
}) {
  const t = copy[lang];
  const uncertain = categoryWriteUncertain(code);
  const [records, setRecords] = useState<CatalogCategory[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [readError, setReadError] = useState<unknown>(null);
  const request = useRef<AbortController | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => { if (records !== null) heading.current?.focus(); }, [records]);

  async function review() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setReadError(null);
    try {
      const catalog = await api.categories(controller.signal);
      if (!controller.signal.aborted) setRecords(catalog.categories.filter(matches));
    } catch (failure) {
      if (!controller.signal.aborted) setReadError(failureCode(failure));
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  return <ActionErrorDialog lang={lang} title={uncertain ? t.categoryUncertain : title}
    description={uncertain ? t.categoryUncertainDetail : code === "forbidden" ? t.categoryOwnerOnly : errorMessage(code, lang)}
    onDismiss={() => onDismiss(records !== null)} actions={<>
      <Button variant={uncertain && records === null ? "outline" : "default"} onClick={() => onDismiss(records !== null)}>{draft ? t.backToDraft : t.returnToCatalog}</Button>
      {uncertain && records === null && <Button disabled={loading} onClick={review}>{loading ? t.loading : t.reviewCatalog}</Button>}
    </>}>
    {readError !== null && <p role="alert" className="mt-3 text-sm text-destructive">{errorMessage(readError, lang)}</p>}
    {records !== null && <section className="mt-4 space-y-2 rounded-xl border border-border p-3 text-start">
      <h3 ref={heading} tabIndex={-1} className="font-semibold">{t.currentCategories}</h3>
      {records.length === 0 ? <p className="text-sm text-muted-foreground">{t.categoryReviewEmpty}</p> :
        <ul className="max-h-52 divide-y divide-border overflow-y-auto">
          {records.map(category => <li key={category.id} className="grid gap-2 py-2">
            <CategoryLabel category={category} lang={lang} />
            <p dir="auto" className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{[category.nameEn, category.nameAr].filter(Boolean).join(" · ")}</p>
            <p className="text-sm text-muted-foreground">{category.archived ? t.archivedCategories : t.activeCategories}{category.deletionBlock && ` · ${errorMessage(category.deletionBlock, lang)}`}</p>
            {onUse && usable?.(category) && <Button variant="outline" onClick={() => onUse(category)}>{t.useReviewedCategory}</Button>}
          </li>)}
        </ul>}
      <p className="text-sm text-muted-foreground">{t.categoryReviewHelp}</p>
    </section>}
  </ActionErrorDialog>;
}
