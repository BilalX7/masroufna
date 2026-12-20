import { useState, type KeyboardEvent } from "react";
import { Pencil, Plus, Search, Shapes } from "lucide-react";
import { activeCatalogCategories, searchCatalogCategories, type CatalogCategory } from "../shared/categories.ts";
import type { Language } from "../shared/expenses.ts";
import type { TransactionType } from "../shared/transactions.ts";
import { CategoryIcon, categoryName } from "./components/CategoryMark.tsx";
import { Button, Input } from "./components/ui.tsx";
import { copy, errorMessage } from "./copy.ts";
import { useWorkspaceCategories } from "./WorkspaceCategories.tsx";
import { CategoryForm } from "./CategoryForm.tsx";

const tabs: TransactionType[] = ["expense", "income"];

export function CategoryCatalog({ lang }: { lang: Language }) {
  const t = copy[lang];
  const { data, error, refresh, categorySaved } = useWorkspaceCategories();
  const [tab, setTab] = useState<TransactionType>("expense");
  const [search, setSearch] = useState("");
  const [form, setForm] = useState<{ type: TransactionType; category?: CatalogCategory } | null>(null);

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
  const visible = searchCatalogCategories(active, search, lang);
  const labels = { expense: t.expenses, income: t.income };

  return <section className="grid gap-5 sm:gap-6" aria-labelledby="settings-title">
    <h1 id="settings-title" className="text-3xl font-bold sm:text-4xl">{t.settings}</h1>
    <section className="grid gap-4" aria-labelledby="categories-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="categories-title" className="text-xl font-semibold">{t.categories}</h2>
        <Button className="rounded-full" disabled={!data} aria-haspopup="dialog" onClick={() => setForm({ type: tab })}><Plus size={18} strokeWidth={1.8} aria-hidden="true" />{t.addCategory}</Button>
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
        {tab === item && <div className="history-card">
          {error != null ? <div className="grid justify-items-start gap-3 bg-coral-soft p-5">
            <p role="alert" className="text-destructive">{errorMessage(error, lang)}</p>
            <Button variant="outline" className="rounded-full" onClick={refresh}>{t.retry}</Button>
          </div> : !data ? <p role="status" className="p-5 text-muted-foreground">{t.loading}</p> : visible.length === 0 ? <div className="grid justify-items-center gap-3 p-8 text-center">
            <span className="history-empty-icon grid size-12 place-items-center rounded-2xl" aria-hidden="true"><Shapes size={22} strokeWidth={1.8} /></span>
            <p role="status" className="text-muted-foreground">{active.length === 0 ? t.categoriesEmpty : t.categoriesNoMatches}</p>
          </div> : <>
            <div className="flex justify-between gap-4 bg-muted px-4 py-3 text-sm font-semibold text-muted-foreground sm:px-5">
              <span>{t.category}</span><span className="me-14">{t.categoryRecords}</span>
            </div>
            <ul className="divide-y divide-border">
              {visible.map(category => <li key={category.id} className="flex min-w-0 items-center gap-3 px-4 py-3 sm:px-5">
                <CategoryIcon category={category} size="md" />
                <span dir="auto" className="min-w-0 flex-1 font-medium [overflow-wrap:anywhere]">{categoryName(category, lang)}</span>
                <span className="money shrink-0 text-sm font-semibold" dir="ltr"><span className="sr-only">{t.categoryRecords} </span>{category.associationCount}</span>
                <Button variant="ghost" className="size-11 shrink-0 rounded-full p-0 text-muted-foreground" aria-label={`${t.editCategory}: ${categoryName(category, lang)}`} title={t.editCategory} aria-haspopup="dialog" onClick={() => setForm({ type: category.type, category })}><Pencil size={17} strokeWidth={1.8} aria-hidden="true" /></Button>
              </li>)}
            </ul>
          </>}
        </div>}
      </div>)}
    </section>
    {form && <CategoryForm lang={lang} {...form} onClose={() => setForm(null)} onSaved={category => { categorySaved(category); setForm(null); setSearch(""); }} />}
  </section>;
}
