import assert from "node:assert/strict";
import { test } from "node:test";
import { suggestExpense } from "../src/features/expenses/expense-suggestions.ts";
import { categories } from "../shared/expenses.ts";
import type { CatalogCategory, CategoryCatalog } from "../shared/categories.ts";

const starterCatalog: CategoryCatalog = {
  categories: Object.entries(categories).map(([id, names]) => ({
    id, type: "expense", nameEn: names.en, nameAr: names.ar, icon: "Shapes", color: "cat-14", archived: false, associationCount: 0, deletionBlock: null,
  })),
};

const petCare: CatalogCategory = {
  id: "pet-care-custom", type: "expense", nameEn: "Pet Care", nameAr: "العناية بالحيوانات الأليفة",
  icon: "PawPrint", color: "cat-7", archived: false, associationCount: 0, deletionBlock: null,
};

test("typed and spoken phrases recognize current custom Category names in either language", () => {
  const catalog = { categories: [...starterCatalog.categories, petCare] };
  assert.deepEqual(suggestExpense("I paid $25 for PET CARE", catalog), {
    amount: "25", currency: "USD", category: petCare.id,
  });
  assert.deepEqual(suggestExpense("دفعت ٣ ملايين ليرة عالعناية بالحيوانات الأليفة", catalog), {
    amount: "3000000", currency: "LBP", category: petCare.id,
  });
});

test("single-language and multiword names match whole words while ambiguous Category matches stay unselected", () => {
  const pet = { ...petCare, id: "pet-single", nameEn: "Pet", nameAr: null };
  const carWash = { ...petCare, id: "car-wash", nameEn: null, nameAr: "غسيل السيارة" };
  const catalog = { categories: [...starterCatalog.categories, petCare, pet, carWash] };
  assert.deepEqual(suggestExpense("$12 for carpet cleaning", catalog), { amount: "12", currency: "USD" });
  assert.deepEqual(suggestExpense("$12 for Pet", catalog), { amount: "12", currency: "USD", category: pet.id });
  assert.deepEqual(suggestExpense("٢٥٠٠٠٠ ليرة على غسيل السيارة", catalog), { amount: "250000", currency: "LBP", category: carWash.id });
  assert.deepEqual(suggestExpense("$12 for pet care", catalog), { amount: "12", currency: "USD" });
  assert.deepEqual(suggestExpense("50 dollars for pet care or fuel", catalog), { amount: "50", currency: "USD" });
  assert.deepEqual(suggestExpense("$12 pet food and care", { categories: [petCare] }), { amount: "12", currency: "USD" });
});

test("significant symbols in a personalized name are kept distinct", () => {
  const course = { ...petCare, id: "symbol-course", nameEn: "C++ Course", nameAr: null };
  const supplies = { ...petCare, id: "supplies", nameEn: "Pet Care & Supplies", nameAr: null };
  const catalog = { categories: [course, supplies] };
  assert.deepEqual(suggestExpense("$30 for C++ course", catalog), { amount: "30", currency: "USD", category: course.id });
  assert.deepEqual(suggestExpense("$30 for C course", catalog), { amount: "30", currency: "USD" });
  assert.deepEqual(suggestExpense("$30 for pet care and supplies", catalog), { amount: "30", currency: "USD", category: supplies.id });
  const cpp = { ...petCare, id: "cpp", nameEn: "C++", nameAr: null };
  const csharp = { ...petCare, id: "csharp", nameEn: "C#", nameAr: null };
  const cplus = { ...petCare, id: "cplus", nameEn: "C+", nameAr: null };
  const symbolCatalog = { categories: [cpp, csharp, cplus] };
  assert.deepEqual(suggestExpense("Paid $25 for C++.", symbolCatalog), { amount: "25", currency: "USD", category: cpp.id });
  assert.deepEqual(suggestExpense("Paid $25 for C#.", symbolCatalog), { amount: "25", currency: "USD", category: csharp.id });
});

test("distinct punctuation in current names and punctuation-only names remain recognizable", () => {
  const slash = { ...petCare, id: "slash", nameEn: "Food/Drink", nameAr: null };
  const hyphen = { ...petCare, id: "hyphen", nameEn: "Food-Drink", nameAr: null };
  const punctuation = { ...petCare, id: "punctuation", nameEn: "!!!", nameAr: null };
  const catalog = { categories: [slash, hyphen, punctuation] };
  assert.deepEqual(suggestExpense("Paid $25 for Food/Drink.", catalog), { amount: "25", currency: "USD", category: slash.id });
  assert.deepEqual(suggestExpense("Paid $25 for Food-Drink.", catalog), { amount: "25", currency: "USD", category: hyphen.id });
  assert.deepEqual(suggestExpense("Paid $25 for !!!", catalog), { amount: "25", currency: "USD", category: punctuation.id });
  assert.deepEqual(suggestExpense("Paid $25 for food drink", { categories: [hyphen] }), { amount: "25", currency: "USD", category: hyphen.id });
  assert.deepEqual(suggestExpense("Paid $25 for food drink", catalog), { amount: "25", currency: "USD" });
});

test("numbers and currency words within a matched multiword Category name do not obscure the monetary expression", () => {
  const racing = { ...petCare, id: "formula-one", nameEn: "Formula 1", nameAr: "سباق فورمولا ١" };
  const dollarStore = { ...petCare, id: "dollar-store", nameEn: "Dollar Store", nameAr: null };
  const monetaryName = { ...petCare, id: "money-name", nameEn: "25 USD", nameAr: null };
  const catalog = { categories: [racing, dollarStore, monetaryName] };
  assert.deepEqual(suggestExpense("Formula 1", catalog), { category: racing.id });
  assert.deepEqual(suggestExpense("Paid $25 for Formula 1.", catalog), { amount: "25", currency: "USD", category: racing.id });
  assert.deepEqual(suggestExpense("دفعت ٢٥ دولار على سباق فورمولا ١", catalog), { amount: "25", currency: "USD", category: racing.id });
  assert.deepEqual(suggestExpense("Paid 900000 LBP at the Dollar Store", catalog), { amount: "900000", currency: "LBP", category: dollarStore.id });
  assert.deepEqual(suggestExpense("50 or 60 dollars for Formula 1", catalog), { currency: "USD", category: racing.id });
  assert.deepEqual(suggestExpense("Paid 25 USD for fuel", { categories: [...starterCatalog.categories, monetaryName] }), { amount: "25", currency: "USD" });
});

test("only unchanged starter names retain their preset keyword recognition", () => {
  const groceries = starterCatalog.categories.find(category => category.id === "groceries")!;
  const rest = starterCatalog.categories.filter(category => category.id !== groceries.id);
  const appearanceChanged: CategoryCatalog = { categories: [...rest, { ...groceries, icon: "PawPrint", color: "cat-7" }] };
  assert.deepEqual(suggestExpense("$20 at the supermarket", appearanceChanged), { amount: "20", currency: "USD", category: "groceries" });
  assert.deepEqual(suggestExpense("٢٠ دولار بالسوبرماركت", appearanceChanged), { amount: "20", currency: "USD", category: "groceries" });
  const renamed: CategoryCatalog = { categories: [...rest, { ...groceries, nameEn: "Pets", nameAr: "حيوانات أليفة" }] };
  assert.deepEqual(suggestExpense("$20 at the supermarket", renamed), { amount: "20", currency: "USD" });
  assert.deepEqual(suggestExpense("$20 for groceries", renamed), { amount: "20", currency: "USD" });
  assert.deepEqual(suggestExpense("٢٠ دولار بالسوبرماركت", renamed), { amount: "20", currency: "USD" });
  assert.deepEqual(suggestExpense("$20 for pets", renamed), { amount: "20", currency: "USD", category: groceries.id });
  assert.deepEqual(suggestExpense("٢٠ دولار عالحيوانات الأليفة", renamed), { amount: "20", currency: "USD", category: groceries.id });
  const englishRenamed: CategoryCatalog = { categories: [...rest, { ...groceries, nameEn: "Pets" }] };
  assert.equal(suggestExpense("سوبرماركت", englishRenamed).category, undefined);
  assert.equal(suggestExpense("مشتريات البقالة", englishRenamed).category, groceries.id);
});

test("only active Expense Categories supplied by the current Workspace are eligible", () => {
  const expense = { ...petCare, id: "local-pet" };
  const income: CatalogCategory = { ...expense, id: "income-pet", type: "income" };
  const foreign = { ...expense, id: "other-workspace-pet" };
  const localCatalog = { categories: [expense, income] };
  const archivedCatalog = { categories: [{ ...expense, archived: true }, income] };
  const deletedCatalog = { categories: [income] };
  assert.equal(suggestExpense("$25 for pet care", localCatalog).category, expense.id);
  assert.equal(suggestExpense("$25 for pet care", { categories: [foreign] }).category, foreign.id);
  for (const catalog of [archivedCatalog, deletedCatalog, null]) {
    assert.deepEqual(suggestExpense("$25 for pet care", catalog), { amount: "25", currency: "USD" });
  }
  const withoutGroceries = { categories: starterCatalog.categories.filter(category => category.id !== "groceries") };
  const archivedGroceries = { categories: starterCatalog.categories.map(category => category.id === "groceries" ? { ...category, archived: true } : category) };
  for (const catalog of [withoutGroceries, archivedGroceries, null]) {
    assert.deepEqual(suggestExpense("$20 at the supermarket", catalog), { amount: "20", currency: "USD" });
  }
});

test("a Lebanese Arabic phrase suggests the amount, currency, and category for a fuel Expense", () => {
  assert.deepEqual(suggestExpense("دفعت ٣ ملايين ليرة على البنزين", starterCatalog), {
    amount: "3000000", currency: "LBP", category: "fuel",
  });
});

test("an omitted or conflicting currency stays unselected", () => {
  assert.deepEqual(suggestExpense("300 for fuel", starterCatalog), { amount: "300", category: "fuel" });
  assert.deepEqual(suggestExpense("300 USD or LBP for fuel", starterCatalog), { amount: "300", category: "fuel" });
});

test("an English phrase maps to a Category in Masroufna and ambiguous amounts are left out", () => {
  assert.deepEqual(suggestExpense("I paid $42.50 for the school bus", starterCatalog), {
    amount: "42.5", currency: "USD", category: "school-bus",
  });
  assert.deepEqual(suggestExpense("50 or 60 dollars for groceries", starterCatalog), {
    currency: "USD", category: "groceries",
  });
  assert.deepEqual(suggestExpense("groceries or fuel", starterCatalog), {});
});

test("common compound number words from speech recognition are interpreted in both languages", () => {
  assert.deepEqual(suggestExpense("twenty-five dollars for fuel", starterCatalog), {
    amount: "25", currency: "USD", category: "fuel",
  });
  assert.deepEqual(suggestExpense("دفعت خمسة وعشرين دولار عالبنزين", starterCatalog), {
    amount: "25", currency: "USD", category: "fuel",
  });
});

test("Lebanese half-million phrases preserve the complete amount", () => {
  for (const [phrase, amount] of [
    ["دفعت مليون ونص ليرة عالبنزين", "1500000"],
    ["دفعت مليونين و نصف ليرة عالبنزين", "2500000"],
    ["دفعت ٣ ملايين ونص ليرة عالبنزين", "3500000"],
    ["دفعت نص مليون ليرة عالبنزين", "500000"],
  ]) {
    assert.deepEqual(suggestExpense(phrase, starterCatalog), { amount, currency: "LBP", category: "fuel" }, phrase);
  }
});

test("quick entry recognizes the added Categories alongside specific school Expenses", () => {
  const cases = [
    ["$20 for education", "education"],
    ["$20 for a shirt", "clothing"],
    ["٢٠ دولار على الأثاث", "home"],
    ["٢٠ دولار عالهدية", "family"],
    ["$20 for savings", "savings"],
    ["$20 for the school bus", "school-bus"],
  ];

  for (const [phrase, category] of cases) {
    assert.equal(suggestExpense(phrase, starterCatalog).category, category, phrase);
  }
});
