import type { Debt, Expense, Goal, Member } from "./types";

export const MEMBERS: Member[] = [
  { id: "p1", name: "Rami", nameAr: "رامي", initials: "R" },
  { id: "p2", name: "Lina", nameAr: "لينا", initials: "L" },
];

export const MONTHLY_INCOME_USD = 3200;

// Deterministic generator so every render shows the same household history.
function lcg(seed: number) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

const TEMPLATES: { cat: string; notes: [string, string][]; min: number; max: number; perMonth: number; lbp?: boolean }[] = [
  { cat: "groceries", notes: [["Spinneys weekly shop", "تسوّق سبينيس الأسبوعي"], ["Fruits & vegetables", "خضار وفواكه"], ["Bakery & manakish", "فرن ومناقيش"], ["Charcutier Aoun", "شاركوتييه عون"]], min: 25, max: 110, perMonth: 7 },
  { cat: "housing", notes: [["Monthly rent", "إيجار الشهر"]], min: 600, max: 600, perMonth: 1 },
  { cat: "electricity", notes: [["Generator subscription", "اشتراك المولّد"], ["EDL bill", "فاتورة كهرباء الدولة"]], min: 40, max: 120, perMonth: 2 },
  { cat: "water", notes: [["Water tank delivery", "نقلة مي"]], min: 12, max: 25, perMonth: 1, lbp: true },
  { cat: "internet", notes: [["Fiber internet", "اشتراك الإنترنت"], ["Alfa recharge", "تشريج ألفا"]], min: 20, max: 40, perMonth: 2 },
  { cat: "fuel", notes: [["Gasoline", "بنزين"], ["Taxi to Hamra", "تاكسي عالحمرا"]], min: 15, max: 60, perMonth: 4, lbp: true },
  { cat: "health", notes: [["Pharmacy", "صيدلية"], ["Pediatrician visit", "زيارة طبيب الأطفال"]], min: 15, max: 90, perMonth: 1 },
  { cat: "education", notes: [["School bus", "باص المدرسة"], ["Books & stationery", "كتب وقرطاسية"]], min: 40, max: 160, perMonth: 1 },
  { cat: "eating", notes: [["Family dinner", "عشاء عائلي"], ["Shawarma night", "سهرة شاورما"], ["Coffee", "قهوة"]], min: 10, max: 70, perMonth: 3 },
  { cat: "clothing", notes: [["Kids' winter jackets", "جواكيت شتوية للولاد"], ["Shoes", "أحذية"]], min: 25, max: 90, perMonth: 1 },
  { cat: "home", notes: [["Cleaning supplies", "مواد تنظيف"], ["Kitchen tools", "أدوات مطبخ"]], min: 10, max: 60, perMonth: 1 },
  { cat: "family", notes: [["Teta's birthday gift", "هدية عيد تيتا"], ["Wedding gift", "نقوط عرس"]], min: 30, max: 100, perMonth: 1 },
  { cat: "savings", notes: [["Monthly savings transfer", "تحويل ادّخار شهري"]], min: 300, max: 300, perMonth: 1 },
];

export const NOTE_AR: Record<string, string> = {};

function buildExpenses(): Expense[] {
  const rnd = lcg(42);
  const out: Expense[] = [];
  const months = ["2026-01","2026-02","2026-03","2026-04","2026-05","2026-06","2026-07","2026-08","2026-09","2026-10","2026-11","2026-12"];
  let n = 0;
  for (const mk of months) {
    const isCurrent = mk === "2026-12";
    const maxDay = isCurrent ? 10 : 28;
    for (const t of TEMPLATES) {
      const count = isCurrent ? Math.max(t.perMonth === 1 ? 1 : 1, Math.round(t.perMonth * 0.4)) : t.perMonth;
      for (let i = 0; i < count; i++) {
        if (isCurrent && ["clothing", "family", "education"].includes(t.cat) && i === 0 && rnd() < 0.3) continue;
        const note = t.notes[Math.floor(rnd() * t.notes.length)] ?? t.notes[0]!;
        const seasonal = t.cat === "groceries" && isCurrent ? 1.25 : 1;
        const usd = Math.round((t.min + rnd() * (t.max - t.min)) * seasonal);
        const day = t.cat === "housing" || t.cat === "savings" ? 1 : 1 + Math.floor(rnd() * maxDay);
        const rate = 89_500 + Math.round(rnd() * 5) * 100;
        const lbpOrig = !!t.lbp;
        const lbp = lbpOrig ? Math.round((usd * rate) / 50_000) * 50_000 : Math.round(usd * rate);
        const id = `e${++n}`;
        NOTE_AR[id] = note[1];
        out.push({
          id, date: `${mk}-${String(day).padStart(2, "0")}`, categoryId: t.cat, note: note[0],
          usd: lbpOrig ? Math.round((lbp / rate) * 100) / 100 : usd, lbp, rate,
          originalCurrency: lbpOrig ? "LBP" : "USD", recordedBy: rnd() < 0.55 ? "p1" : "p2",
          status: rnd() < 0.03 ? "voided" : "paid",
        });
      }
    }
  }
  return out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

export const SEED_EXPENSES = buildExpenses();

export const SEED_GOALS: Goal[] = [
  { id: "g1", en: "Family car", ar: "سيارة العائلة", icon: "Car", targetUsd: 9000, savedUsd: 3850, monthlyUsd: 450 },
  { id: "g2", en: "New salon furniture", ar: "أثاث الصالون الجديد", icon: "Sofa", targetUsd: 3000, savedUsd: 1200, monthlyUsd: 200 },
  { id: "g3", en: "Summer trip to Cyprus", ar: "رحلة صيفية إلى قبرص", icon: "Plane", targetUsd: 2400, savedUsd: 1900, monthlyUsd: 150 },
  { id: "g4", en: "Emergency fund", ar: "صندوق الطوارئ", icon: "PiggyBank", targetUsd: 6000, savedUsd: 5100, monthlyUsd: 300 },
];

export const SEED_DEBTS: Debt[] = [
  { id: "d1", direction: "owe", partyEn: "Uncle Georges", partyAr: "عمّو جورج", noteEn: "Help with school fees", noteAr: "مساعدة بأقساط المدرسة", totalUsd: 1500, paidUsd: 900, dueDate: "2027-03-01" },
  { id: "d2", direction: "owe", partyEn: "Abou Khalil Furniture", partyAr: "مفروشات أبو خليل", noteEn: "Fridge installments", noteAr: "تقسيط البرّاد", totalUsd: 800, paidUsd: 600, dueDate: "2026-12-15" },
  { id: "d3", direction: "owe", partyEn: "Neighborhood shop", partyAr: "دكانة الحي", noteEn: "Monthly tab", noteAr: "دفتر الشهر", totalUsd: 120, paidUsd: 0, dueDate: "2026-12-05" },
  { id: "d4", direction: "owed", partyEn: "Cousin Nadim", partyAr: "ابن العم نديم", noteEn: "Car repair loan", noteAr: "دين تصليح السيارة", totalUsd: 600, paidUsd: 250, dueDate: "2027-01-20" },
  { id: "d5", direction: "owed", partyEn: "Maya (sister)", partyAr: "مايا (الأخت)", noteEn: "Concert tickets", noteAr: "بطاقات الحفلة", totalUsd: 90, paidUsd: 90, dueDate: "2026-11-30" },
];
