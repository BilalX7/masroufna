import Decimal from "decimal.js";
import { categories, type Category, type StarterExpenseCategory, type Currency } from "../shared/expenses.ts";
import { activeCatalogCategories, type CategoryCatalog } from "../shared/categories.ts";
import { latinDigits, parseAmount } from "../shared/money.ts";

export type ExpenseSuggestion = { amount?: string; currency?: Currency; category?: Category };

const numberWords: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100,
  واحد: 1, اثنين: 2, اتنين: 2, تنين: 2, ثلاثة: 3, تلاتة: 3, ثلاث: 3, تلات: 3,
  اربعة: 4, اربع: 4, خمسة: 5, خمس: 5, ستة: 6, سبعة: 7, ثمانية: 8, تسعة: 9, عشرة: 10,
  عشرين: 20, ثلاثين: 30, تلاتين: 30, اربعين: 40, خمسين: 50, ستين: 60, سبعين: 70, ثمانين: 80, تمانين: 80, تسعين: 90,
  مية: 100, مئة: 100, ميتين: 200, مئتين: 200, الف: 1000, الفين: 2000, مليون: 1000000, مليونين: 2000000,
  نص: 0.5, نصف: 0.5, ربع: 0.25,
};

const implicitScales = new Map([["مليون", 1_000_000], ["مليونين", 1_000_000], ["الف", 1000], ["الفين", 1000]]);

function wordsBetween(min: number, max: number, english: boolean) {
  return Object.entries(numberWords)
    .filter(([word, value]) => value >= min && value <= max && /^[a-z]+$/.test(word) === english)
    .map(([word]) => word).join("|");
}

const englishCompound = `(?:${wordsBetween(20, 90, true)})(?:-|\\s+)(?:${wordsBetween(1, 9, true)})`;
const arabicCompound = `(?:${wordsBetween(1, 9, false)})\\s+و\\s*(?:${wordsBetween(20, 90, false)})`;
const millions = /^(?:million|m|مليون|ملايين)$/;
const amountPattern = new RegExp(
  `(?<![\\p{L}\\p{N}])(-?\\d[\\d,.]*|${englishCompound}|${arabicCompound}|${Object.keys(numberWords).join("|")})(?:\\s*(million|thousand|ملايين|مليون|الاف|الف|[km]))?(?:\\s+و\\s*(نصف|نص|ربع))?(?![\\p{L}\\p{N}])`,
  "gu",
);

const categoryKeywords: Partial<Record<StarterExpenseCategory, RegExp>> = {
  electricity: /^(?:edl|electric(?:ity)?|generator|كهربا(?:ء)?|مولد)$/,
  water: /^(?:water|مياه|مي)$/,
  internet: /^(?:internet|wifi|انترنت)$/,
  rent: /^(?:rent|ايجار)$/,
  "school-fees": /^(?:school fees|tuition|قسط|اقساط)$/,
  "school-bus": /^(?:school bus|باص المدرسة|باص مدرسة)$/,
  tutoring: /^(?:tutoring|tutor|دروس خصوصية)$/,
  fuel: /^(?:fuel|gas|gasoline|petrol|بنزين|مازوت)$/,
  groceries: /^(?:grocery|groceries|supermarket|بقالة|سوبرماركت|سوبر ماركت|خضار)$/,
  "eating-out": /^(?:restaurant|dinner|lunch|coffee|مطعم|عشا|غدا|قهوة|شاورما)$/,
  health: /^(?:pharmacy|doctor|medicine|صيدلية|طبيب|حكيم|دوا(?:ء)?)$/,
  education: /^(?:education|school supplies|تعليم|قرطاسية|كتب مدرسية)$/,
  clothing: /^(?:clothing|clothes|shirt|shoes|jacket|ملابس|تياب|ثياب|قميص|حذاء|احذية)$/,
  home: /^(?:furniture|sofa|couch|household supplies|اثاث|كنبة|مفروشات)$/,
  family: /^(?:gifts?|هدية|هدايا|نقوط)$/,
  savings: /^(?:savings|ادخار|تحويش)$/,
};

function normalizeText(text: string) {
  return latinDigits(text.normalize("NFKC").toLowerCase())
    .replaceAll("٬", ",").replaceAll("٫", ".").replaceAll("−", "-")
    .replace(/[\u064B-\u065F\u0670ـ]/g, "").replace(/[أإآ]/g, "ا");
}

const arabicPrefix = /^(?:وعال|عال|بال|وال|لل|ال)/;

function categoryWordForms(text: string) {
  return (text.match(/[\p{L}\p{M}\p{N}]+|[\p{S}#&]+/gu) ?? []).map(word => {
    if (word === "&") return [word, "and", "و"];
    const withoutPrefix = word.replace(arabicPrefix, "");
    return withoutPrefix && withoutPrefix !== word ? [word, withoutPrefix] : [word];
  });
}

function matchesCategoryName(words: string[][], name: string | null) {
  if (!name) return false;
  const nameForms = categoryWordForms(normalizeText(name));
  return nameForms.length > 0 && words.some((_, index) => nameForms.every((forms, offset) =>
    forms.some(form => words[index + offset]?.includes(form))));
}

export function suggestExpense(text: string, catalog: CategoryCatalog | null): ExpenseSuggestion {
  const normalized = normalizeText(text);
  const suggestion: ExpenseSuggestion = {};
  const amounts = [...normalized.matchAll(amountPattern)];

  if (amounts.length === 1) {
    const [, value, scale, fraction] = amounts[0];
    const parts = value.split(/\s+و\s*|\s+|(?<=[a-z])-/);
    const amount = parseAmount(parts.every(part => Object.hasOwn(numberWords, part))
      ? String(parts.reduce((sum, part) => sum + numberWords[part], 0))
      : value.replace(/[.,]$/, ""));
    if (amount !== null) {
      const factor = scale ? (millions.test(scale) ? 1_000_000 : 1000) : 1;
      const total = new Decimal(amount).times(factor);
      const fractionUnit = scale ? factor : implicitScales.get(value) ?? 1;
      const withFraction = fraction ? total.plus(new Decimal(numberWords[fraction]).times(fractionUnit)) : total;
      const scaled = parseAmount(withFraction.toFixed());
      if (scaled !== null) suggestion.amount = scaled;
    }
  }

  const usd = /\$|\busd\b|\bdollars?\b|دولار/.test(normalized);
  const lbp = /\blbp\b|\bliras?\b|\bl\.\s*l\b|ليرة|ليرات|ل\.\s*ل/.test(normalized);
  if (usd !== lbp) suggestion.currency = usd ? "USD" : "LBP";

  const words = normalized.match(/\p{L}+/gu) ?? [];
  const terms = words.flatMap((word, index) => [
    word, word.replace(arabicPrefix, ""), `${word} ${words[index + 1] ?? ""}`,
  ]);
  const textForms = categoryWordForms(normalized);
  const matches = activeCatalogCategories(catalog, "expense").filter(category => {
    if (matchesCategoryName(textForms, category.nameEn) || matchesCategoryName(textForms, category.nameAr)) return true;
    if (!Object.hasOwn(categories, category.id)) return false;
    const starterId = category.id as StarterExpenseCategory;
    const starter = categories[starterId];
    const keywords = categoryKeywords[starterId];
    return category.nameEn === starter.en && category.nameAr === starter.ar && keywords !== undefined && terms.some(term => keywords.test(term));
  });
  if (matches.length === 1) suggestion.category = matches[0].id;

  return suggestion;
}
