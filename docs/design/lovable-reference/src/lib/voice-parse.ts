import type { Currency } from "./money";

export interface ParsedSpeech {
  amount: number | null;
  currency: Currency;
  categoryId: string;
  note: string;
}

const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const normalizeDigits = (s: string) => s.replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d))).replace(/[٬،]/g, ",");

const WORD_NUMBERS: Record<string, number> = {
  "واحد": 1, "مليون": 1, "مليونين": 2, "اثنين": 2, "تنين": 2, "ثلاث": 3, "تلات": 3, "ثلاثة": 3, "تلاتة": 3, "اربع": 4, "أربع": 4, "خمس": 5, "ستة": 6, "سبع": 7, "ثمان": 8, "تمن": 8, "تسع": 9, "عشر": 10, "عشرة": 10, "مية": 100, "مئة": 100, "ميتين": 200, "مئتين": 200,
  one: 1, two: 2, three: 3, four: 4, five: 5, ten: 10, twenty: 20, fifty: 50, hundred: 100,
};

const CATEGORY_KEYWORDS: [string, string[]][] = [
  ["fuel", ["بنزين", "مازوت", "تاكسي", "سرفيس", "fuel", "gas", "petrol", "gasoline", "taxi", "transport"]],
  ["groceries", ["سوبرماركت", "خضار", "فواكه", "لحمة", "خبز", "فرن", "grocer", "supermarket", "vegetable", "bread", "spinneys", "food"]],
  ["electricity", ["مولد", "مولّد", "كهربا", "كهرباء", "اشتراك", "generator", "electric"]],
  ["water", ["مي", "مياه", "water"]],
  ["internet", ["انترنت", "إنترنت", "تشريج", "ألفا", "تاتش", "internet", "phone", "recharge"]],
  ["health", ["دوا", "دواء", "صيدلية", "حكيم", "طبيب", "pharmacy", "doctor", "medicine"]],
  ["education", ["مدرسة", "قسط", "كتب", "school", "tuition", "books"]],
  ["eating", ["مطعم", "عشا", "غدا", "شاورما", "قهوة", "restaurant", "dinner", "lunch", "coffee"]],
  ["clothing", ["تياب", "ثياب", "صبابيط", "أحذية", "clothes", "shoes", "jacket"]],
  ["home", ["أثاث", "اثاث", "كنبة", "furniture", "sofa", "cleaning"]],
  ["housing", ["إيجار", "ايجار", "rent"]],
  ["family", ["هدية", "نقوط", "gift", "birthday"]],
];

export function parseSpeech(text: string): ParsedSpeech {
  const raw = normalizeDigits(text.trim());
  const lower = raw.toLowerCase();

  let currency: Currency = "USD";
  if (/(ليرة|ليرات|ل\.ل|lira|lbp|l\.l|pounds?)/i.test(lower)) currency = "LBP";
  if (/(دولار|\$|dollars?|usd)/i.test(lower)) currency = "USD";

  let amount: number | null = null;
  const num = lower.match(/(\d+(?:[.,]\d+)*)/);
  if (num?.[1]) {
    const cleaned = num[1].includes(".") && num[1].split(".").pop()!.length <= 2 ? num[1].replace(/,/g, "") : num[1].replace(/[.,]/g, "");
    amount = Number(cleaned);
  } else {
    for (const [w, v] of Object.entries(WORD_NUMBERS)) {
      if (new RegExp(`(^|\\s)${w}(\\s|$)`).test(lower)) { amount = v; break; }
    }
  }
  if (amount !== null) {
    if (/(ملايين|مليون|million|\bm\b)/.test(lower)) amount *= 1_000_000;
    else if (/(الف|ألف|آلاف|الاف|thousand|\bk\b)/.test(lower)) amount *= 1_000;
  }

  let categoryId = "other";
  for (const [cat, words] of CATEGORY_KEYWORDS) {
    if (words.some((w) => lower.includes(w))) { categoryId = cat; break; }
  }

  return { amount, currency, categoryId, note: text.trim() };
}
