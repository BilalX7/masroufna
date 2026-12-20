import { useState, type KeyboardEvent } from "react";
import { Archive, ArchiveRestore, Pencil, Plus, Search, Shapes } from "lucide-react";
import { activeCatalogCategories, searchCatalogCategories, type CatalogCategory } from "../shared/categories.ts";
import type { Language } from "../shared/expenses.ts";
import type { TransactionType } from "../shared/transactions.ts";
import { CategoryIcon, CategoryLabel, categoryName } from "./components/CategoryMark.tsx";
import { Button, Input } from "./components/ui.tsx";
import { copy, errorMessage } from "./copy.ts";
import { useWorkspaceCategories } from "./WorkspaceCategories.tsx";
import { CategoryForm } from "./CategoryForm.tsx";
import { api, failureCode } from "./api.ts";
import { DeleteRecordAction } from "./DeleteRecordAction.tsx";

const tabs: TransactionType[] = ["expense", "income"];

export function CategoryCatalog({ lang }: { lang: Language }) {
  const t = copy[lang];
  const { data, error, loading, refresh, categorySaved, categoryDeleted } = useWorkspaceCategories();
  const [tab, setTab] = useState<TransactionType>("expense");
  const [search, setSearch] = useState("");
  const [form, setForm] = useState<{ type: TransactionType; category?: CatalogCategory } | null>(null);
  const [changing, setChanging] = useState<string | null>(null);
  const [actionError, setActionError] = useState<unknown>(null);

  function moveTab(event: KeyboardEvent<HTMLDivElement>) {
    let next: TransactionType;
    if (event.key === "Home") next = "expense";
    else if (event.key === "End") next = "income";
    else if (event.key === "ArrowLeft" || event.key === "ArrowRight") next = tab === "expense" ? "income" : "expense";
    else return;
    event.preventDefault();
    setTab(next);
    event.currentTarget.querySelector<HTMLButtonElement>(`#category-tab-${next}`)?.focus();
  }

  const active = activeCatalogCategories(data, tab);
  const archived = data?.categories.filter(category => category.type === tab && category.archived) ?? [];
  const labels = { expense: t.expenses, income: t.income };

  async function changeAvailability(category: CatalogCategory) {
    if (changing) return;
    setChanging(category.id);
    setActionError(null);
    try {
      categorySaved(await api.setCategoryArchived(category.id, !category.archived));
    } catch (failure) {
      setActionError(failureCode(failure));
      refresh();
    } finally {
      setChanging(null);
    }
  }

  async function deleteCategory(category: CatalogCategory) {
    setActionError(null);
    try {
      await api.deleteCategory(category.id);
    } catch (failure) {
      setActionError(failureCode(failure));
      refresh();
      throw failure;
    }
  }

  function categoryList(categories: CatalogCategory[], empty: string) {
    const visible = searchCatalogCategories(categories, search, lang);
    return <div className="history-card">
      {visible.length === 0 ? <div className="grid justify-items-center gap-3 p-8 text-center">
        <span className="history-empty-icon grid size-12 place-items-center rounded-2xl" aria-hidden="true"><Shapes size={22} strokeWidth={1.8} /></span>
        <p role="status" className="text-muted-foreground">{categories.length === 0 ? empty : t.categoriesNoMatches}</p>
      </div> : <>
        <div className="flex justify-between gap-4 bg-muted px-4 py-3 text-sm font-semibold text-muted-foreground sm:px-5">
          <span>{t.category}</span><span className="sm:me-36">{t.categoryRecords}</span>
        </div>
        <ul className="divide-y divide-border">
          {visible.map(category => {
            const label = categoryName(category, lang);
            const action = category.archived ? t.restoreCategory : t.archiveCategory;
            const Icon = category.archived ? ArchiveRestore : Archive;
            return <li key={category.id} className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-3 py-3 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto] sm:px-5">
              <CategoryIcon category={category} size="md" />
              <div className="grid min-w-0 gap-0.5"><span dir="auto" className="font-medium [overflow-wrap:anywhere]">{label}</span>
                {category.deletionBlock && <span className="text-xs text-muted-foreground">{errorMessage(category.deletionBlock, lang)}</span>}
              </div>
              <span className="money shrink-0 text-sm font-semibold" dir="ltr"><span className="sr-only">{t.categoryRecords} </span>{category.associationCount}</span>
              <div className="col-span-3 flex justify-self-end sm:col-span-1">
                <Button variant="ghost" className="size-11 rounded-full p-0 text-muted-foreground" aria-label={`${t.editCategory}: ${label}`} title={t.editCategory} aria-haspopup="dialog" disabled={changing !== null} onClick={() => setForm({ type: category.type, category })}><Pencil size={17} strokeWidth={1.8} aria-hidden="true" /></Button>
                <Button variant="ghost" className="size-11 rounded-full p-0 text-muted-foreground" aria-label={`${action}: ${label}`} title={action} disabled={changing !== null} onClick={() => void changeAvailability(category)}><Icon size={18} strokeWidth={1.8} aria-hidden="true" /></Button>
                <DeleteRecordAction lang={lang} iconOnly triggerLabel={`${t.deleteCategory}: ${label}`} disabled={loading || changing !== null || category.deletionBlock !== null}
                  labels={{ action: t.deleteCategory, title: t.deleteCategoryConfirm, effect: t.deleteCategoryEffect, conflict: t.deleteCategoryConflict }}
                  summary={<CategoryLabel category={category} lang={lang} />} note={null}
                  onConfirm={() => deleteCategory(category)} onDeleted={() => categoryDeleted(category.id)} onRefresh={refresh} />
              </div>
            </li>;
          })}
        </ul>
      </>}
    </div>;
  }

  return <section className="grid gap-5 sm:gap-6" aria-labelledby="settings-title">
    <h1 id="settings-title" className="text-3xl font-bold sm:text-4xl">{t.settings}</h1>
    <section className="grid gap-4" aria-labelledby="categories-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="categories-title" className="text-xl font-semibold">{t.categories}</h2>
        <Button className="rounded-full" disabled={!data || changing !== null} aria-haspopup="dialog" onClick={() => setForm({ type: tab })}><Plus size={18} strokeWidth={1.8} aria-hidden="true" />{t.addCategory}</Button>
      </div>
      <div role="tablist" aria-label={t.categories} onKeyDown={moveTab} className="grid grid-cols-2 gap-1 rounded-full border border-border bg-muted p-1 sm:w-fit sm:min-w-64">
        {tabs.map(item => <Button key={item} id={`category-tab-${item}`} role="tab" variant="ghost" tabIndex={tab === item ? 0 : -1}
          aria-selected={tab === item} aria-controls={`category-panel-${item}`} onClick={() => setTab(item)}
          className="rounded-full text-sm text-muted-foreground aria-selected:bg-card aria-selected:text-primary aria-selected:shadow-sm">{labels[item]}</Button>)}
      </div>
      <div className="relative sm:max-w-md">
        <Search className="pointer-events-none absolute start-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input type="search" aria-label={t.categorySearch} placeholder={t.categorySearch} value={search} onChange={event => setSearch(event.target.value)} className="history-filter-control ps-10" />
      </div>
      {tabs.map(item => <div key={item} id={`category-panel-${item}`} role="tabpanel" aria-labelledby={`category-tab-${item}`} hidden={tab !== item}>
        {tab === item && <div className="grid gap-4">
          {error != null ? <div className="grid justify-items-start gap-3 bg-coral-soft p-5">
            <p role="alert" className="text-destructive">{errorMessage(error, lang)}</p>
            <Button variant="outline" className="rounded-full" onClick={refresh}>{t.retry}</Button>
          </div> : !data ? <p role="status" className="p-5 text-muted-foreground">{t.loading}</p> : <>
            {actionError != null && <p role="alert" className="rounded-xl bg-coral-soft p-3 text-sm text-destructive">{errorMessage(actionError, lang)}</p>}
            {changing && <p role="status" className="text-sm text-muted-foreground">{t.saving}</p>}
            <section aria-label={t.activeCategories} className="grid gap-2"><h3 className="font-semibold">{t.activeCategories}</h3>{categoryList(active, t.categoriesEmpty)}</section>
            <section aria-label={t.archivedCategories} className="grid gap-2"><h3 className="font-semibold">{t.archivedCategories}</h3>{categoryList(archived, t.archivedCategoriesEmpty)}</section>
          </>}
        </div>}
      </div>)}
    </section>
    {form && <CategoryForm lang={lang} {...form} onClose={() => setForm(null)} onSaved={category => { categorySaved(category); setForm(null); setSearch(""); }} />}
  </section>;
}
