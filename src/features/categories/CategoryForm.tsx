import { useEffect, useRef, useState, type FormEvent } from "react";
import { Check, X } from "lucide-react";
import { categoryColors, categoryIcons, type CatalogCategory, type CategoryColor, type CategoryIconName } from "../../../shared/categories.ts";
import type { Language } from "../../../shared/expenses.ts";
import type { TransactionType } from "../../../shared/transactions.ts";
import { api, failureCode } from "../../lib/api.ts";
import { catalogIcons, CategoryGlyph, categoryName } from "./CategoryMark.tsx";
import { Button, Input } from "../../components/ui.tsx";
import { useModalDialog } from "../../components/useModalDialog.ts";
import { copy, errorMessage } from "../../i18n/copy.ts";
import { useWorkspaceCategories } from "./WorkspaceCategories.tsx";
import { useActionFeedback } from "../../components/ActionFeedback.tsx";
import { CategoryActionError, categoryWriteUncertain, sameCategoryPresentation } from "./CategoryActionFeedback.tsx";

const iconLabels: Record<CategoryIconName, Record<Language, string>> = {
  Baby: { en: "Baby", ar: "طفل" }, BookOpen: { en: "Book", ar: "كتاب" }, BriefcaseBusiness: { en: "Briefcase", ar: "حقيبة عمل" }, Building2: { en: "Building", ar: "مبنى" },
  BusFront: { en: "Bus", ar: "حافلة" }, Car: { en: "Car", ar: "سيارة" }, ChartNoAxesCombined: { en: "Chart", ar: "رسم بياني" }, Coffee: { en: "Coffee", ar: "قهوة" },
  Droplets: { en: "Water", ar: "مياه" }, Dumbbell: { en: "Fitness", ar: "رياضة" }, Fuel: { en: "Fuel", ar: "وقود" }, Gift: { en: "Gift", ar: "هدية" },
  GraduationCap: { en: "Education", ar: "تعليم" }, HeartPulse: { en: "Health", ar: "صحة" }, Home: { en: "Home", ar: "منزل" }, Laptop: { en: "Laptop", ar: "حاسوب" },
  PawPrint: { en: "Paw print", ar: "بصمة حيوان" }, PiggyBank: { en: "Savings", ar: "ادّخار" }, Plane: { en: "Plane", ar: "طائرة" }, Shapes: { en: "Shapes", ar: "أشكال" },
  Shirt: { en: "Clothing", ar: "ملابس" }, ShoppingBasket: { en: "Basket", ar: "سلّة" }, Sofa: { en: "Furniture", ar: "أثاث" }, UtensilsCrossed: { en: "Dining", ar: "طعام" },
  Wallet: { en: "Wallet", ar: "محفظة" }, Wifi: { en: "Internet", ar: "إنترنت" }, Wrench: { en: "Tools", ar: "أدوات" }, Zap: { en: "Electricity", ar: "كهرباء" },
};

const colorLabels: Record<Language, string[]> = {
  en: ["Green", "Slate blue", "Gold", "Sky blue", "Violet", "Orange", "Coral", "Teal", "Amber", "Pink", "Olive", "Rose", "Emerald", "Gray"],
  ar: ["أخضر", "أزرق رمادي", "ذهبي", "أزرق سماوي", "بنفسجي", "برتقالي", "مرجاني", "فيروزي", "كهرماني", "زهري", "زيتوني", "وردي", "زمردي", "رمادي"],
};

export function CategoryForm({ lang, type, category, onClose, onSaved }: { lang: Language; type: TransactionType; category?: CatalogCategory; onClose: () => void; onSaved: (category: CatalogCategory) => void }) {
  const t = copy[lang];
  const { refresh, canCreateCategory, pendingSaveReview, setPendingSaveReview } = useWorkspaceCategories();
  const { showSuccess, dismissSuccess } = useActionFeedback();
  const [nameEn, setNameEn] = useState(category?.nameEn ?? "");
  const [nameAr, setNameAr] = useState(category?.nameAr ?? "");
  const [icon, setIcon] = useState<CategoryIconName>(category?.icon ?? "Shapes");
  const [color, setColor] = useState<CategoryColor>(category?.color ?? "cat-14");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [actionError, setActionError] = useState<unknown>(null);
  const [unconfirmed, setUnconfirmed] = useState<unknown>(null);
  const submitting = useRef(false);
  const active = useRef(true);
  const submitButton = useRef<HTMLButtonElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const dialog = useModalDialog(() => { if (!submitting.current && actionError === null) onClose(); });
  useEffect(() => {
    active.current = true;
    dismissSuccess();
    return () => { active.current = false; };
  }, [dismissSuccess]);

  const presentation = { nameEn, nameAr, icon, color };
  const namesInvalid = error === "category-name" || error === "category-name-taken";
  const fieldsDisabled = busy || unconfirmed !== null || !canCreateCategory;
  const reviewInput = pendingSaveReview?.input ?? { type, ...presentation };
  const reviewId = pendingSaveReview ? pendingSaveReview.id : category?.id;

  function finishSave(saved: CatalogCategory, reviewed = false) {
    if (!saved?.id || saved.type !== type || (category ? saved.id !== category.id : saved.archived) || !sameCategoryPresentation(saved, presentation)) {
      throw new Error("Unconfirmed Category response");
    }
    showSuccess({ title: reviewed ? t.categoryFound : category ? t.categoryUpdated : t.categoryCreated, detail: <bdi>{categoryName(saved, lang)}</bdi> });
    if (reviewed) setPendingSaveReview(null);
    dialog.ref.current?.close();
    onSaved(saved);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || actionError !== null || !canCreateCategory) return;
    if (unconfirmed !== null) { setActionError(unconfirmed); return; }
    if (pendingSaveReview !== null) { setActionError(pendingSaveReview.code); return; }
    if (!nameEn.trim() && !nameAr.trim()) { setError("category-name"); return; }
    setError(null);
    submitting.current = true;
    setBusy(true);
    try {
      const saved = await (category ? api.updateCategory(category.id, presentation) : api.createCategory({ type, ...presentation }));
      if (active.current) finishSave(saved);
    } catch (failure) {
      if (active.current) {
        const code = failureCode(failure);
        setError(code);
        setActionError(code);
        if (categoryWriteUncertain(code)) {
          setUnconfirmed(code);
          setPendingSaveReview({ code, input: { type, ...presentation }, id: category?.id });
        }
        refresh();
      }
    } finally {
      submitting.current = false;
      if (active.current) setBusy(false);
    }
  }

  return <><dialog {...dialog} className="expense-dialog" aria-labelledby="category-form-title" onKeyDown={event => {
    if (event.key !== "Escape") return;
    // Dismiss this dialog without triggering close requests on the underlying Transaction.
    event.preventDefault();
    event.stopPropagation();
    if (!submitting.current && actionError === null) onClose();
  }}>
    <div className="expense-dialog-body grid gap-4">
      <div className="flex items-start justify-between gap-3">
        <div><h2 id="category-form-title" className="text-xl font-semibold">{category ? t.editCategory : t.addCategory}</h2><p className="text-sm text-muted-foreground">{type === "expense" ? t.expenses : t.income}</p></div>
        <Button variant="ghost" className="expense-dialog-close" aria-label={t.close} onClick={onClose} disabled={busy}><X size={17} aria-hidden="true" /></Button>
      </div>
      <form className="grid gap-4" onSubmit={save} noValidate>
        <label className="grid gap-1.5 text-sm font-semibold">{t.categoryNameEnglish}<Input dir="ltr" autoFocus value={nameEn} onChange={event => { setNameEn(event.target.value); setError(null); }} disabled={fieldsDisabled} aria-invalid={namesInvalid || undefined} /></label>
        <label className="grid gap-1.5 text-sm font-semibold">{t.categoryNameArabic}<Input dir="rtl" value={nameAr} onChange={event => { setNameAr(event.target.value); setError(null); }} disabled={fieldsDisabled} aria-invalid={namesInvalid || undefined} /></label>
        {namesInvalid && <p role="alert" className="text-sm text-destructive">{errorMessage(error, lang)}</p>}
        <fieldset disabled={fieldsDisabled} className="min-w-0">
          <legend className="mb-2 text-sm font-semibold">{t.categoryIcon}</legend>
          <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-7">
            {categoryIcons.map(choice => <label key={choice} className="cursor-pointer">
              <input type="radio" name="category-icon" className="peer sr-only" checked={choice === icon} onChange={() => setIcon(choice)} aria-label={iconLabels[choice][lang]} />
              <span title={iconLabels[choice][lang]} className="grid h-11 min-w-0 place-items-center rounded-xl border border-border peer-checked:border-primary peer-checked:ring-1 peer-checked:ring-primary peer-focus-visible:outline-2 peer-focus-visible:outline-ring">
                <CategoryGlyph icon={catalogIcons[choice]} color={`var(--${color})`} />
              </span>
            </label>)}
          </div>
          {error === "category-icon" && <p role="alert" className="text-sm text-destructive">{errorMessage(error, lang)}</p>}
        </fieldset>
        <fieldset disabled={fieldsDisabled} className="min-w-0">
          <legend className="mb-2 text-sm font-semibold">{t.categoryColor}</legend>
          <div className="grid max-w-80 grid-cols-7 justify-items-center gap-2">
            {categoryColors.map((choice, index) => <label key={choice} className="w-full max-w-9 cursor-pointer">
              <input type="radio" name="category-color" className="peer sr-only" checked={choice === color} onChange={() => setColor(choice)} aria-label={colorLabels[lang][index]} />
              <span title={colorLabels[lang][index]} style={{ backgroundColor: `var(--${choice})` }} className="grid aspect-square w-full max-w-9 place-items-center rounded-full peer-checked:ring-2 peer-checked:ring-primary peer-checked:ring-offset-2 peer-focus-visible:outline-2 peer-focus-visible:outline-ring">
                {choice === color && <Check size={16} className="text-primary-foreground" aria-hidden="true" />}
              </span>
            </label>)}
          </div>
          {error === "category-color" && <p role="alert" className="text-sm text-destructive">{errorMessage(error, lang)}</p>}
        </fieldset>
        <div className="flex items-center gap-3 rounded-xl border border-border p-3">
          <CategoryGlyph icon={catalogIcons[icon]} color={`var(--${color})`} size="md" />
          <span dir="auto" className="min-w-0 font-medium [overflow-wrap:anywhere]">{(lang === "ar" ? nameAr.trim() || nameEn.trim() : nameEn.trim() || nameAr.trim()) || t.category}</span>
        </div>
        {!canCreateCategory && <p role="alert" className="text-sm text-destructive">{t.categoryOwnerOnly}</p>}
        <div className="flex flex-wrap gap-2"><Button ref={cancelButton} variant="ghost" onClick={onClose} disabled={busy}>{t.cancel}</Button><Button ref={submitButton} type="submit" className="flex-1 rounded-full" disabled={busy || !canCreateCategory}>{busy ? t.saving : pendingSaveReview !== null ? t.reviewCatalog : t.saveCategory}</Button></div>
      </form>
    </div>
  </dialog>{actionError !== null && <CategoryActionError lang={lang} title={category ? t.categoryUpdateFailed : t.categoryCreateFailed} code={actionError}
    matches={entry => reviewId ? entry.id === reviewId : entry.type === reviewInput.type && [entry.nameEn, entry.nameAr].some(name =>
      name !== null && [reviewInput.nameEn, reviewInput.nameAr].some(input => input?.trim().normalize("NFC").toLowerCase() === name.normalize("NFC").toLowerCase()))}
    usable={entry => canCreateCategory && entry.type === type && (category ? entry.id === category.id : !entry.archived) && sameCategoryPresentation(entry, presentation)}
    onUse={entry => finishSave(entry, true)} draft onDismiss={reviewed => {
      if (reviewed) { setUnconfirmed(null); setPendingSaveReview(null); }
      setActionError(null);
      refresh();
      requestAnimationFrame(() => (submitButton.current?.disabled ? cancelButton.current : submitButton.current)?.focus());
    }} />}</>;
}
