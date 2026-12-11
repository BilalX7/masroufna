import type { BillingMonths, ErrorCode, Language, Parent } from "../shared/expenses.ts";

export const copy = {
  en: {
    app: "Masroufna", language: "العربية", landingTitle: "Household expenses",
    landingBody: "Record everyday purchases and bills in USD or LBP.", signIn: "Sign in", signOut: "Sign out",
    chooseParent: "Choose a local test account", back: "Back", loading: "Loading…", retry: "Try again",
    addExpense: "Add expense", monthView: "Monthly expenses", month: "Payment month", empty: "No expenses this month yet.",
    monthTotal: "Total spent in USD", paidByCurrency: "Paid in each currency",
    currencyName: { USD: "US dollars", LBP: "Lebanese pounds" },
    spendingByCategory: "Spending by category", recentExpenses: "Recent expenses",
    amount: "Amount paid", currency: "Currency", rate: "Payment rate (LBP per USD)", usdEquivalent: "USD equivalent",
    category: "Category", chooseCategory: "Choose a category", payer: "Payer", recorder: "Recorded by",
    date: "Payment date", billingMonths: "Billing months", optional: "Optional", from: "From", through: "Through",
    billingHint: "Use the months the bill covers, if any.", save: "Save expense", saving: "Saving…",
    details: "Expense details", previousMonth: "Previous month", nextMonth: "Next month", original: "Original amount",
    editExpense: "Correct expense", saveCorrection: "Save correction", cancel: "Cancel",
    correctionHistory: "Correction history", previousValues: "Previous values", none: "None",
    voidExpense: "Void expense", voidConfirm: "Void this expense?",
    voidEffect: "This removes the payment from spending totals and keeps the expense in your records.",
    voidReason: "Reason for voiding", voidedExpense: "Voided expense",
    voidedBy: "Voided by", voidedAt: "Voided on", voidedExpenses: "Voided expenses",
    noActiveExpenses: "No active expenses this month.",
    voidConflict: "This expense has changed. Close this dialog to see its current details.",
  },
  ar: {
    app: "مصروفنا", language: "English", landingTitle: "مصاريف البيت",
    landingBody: "سجّل مشتريات البيت وفواتيره بالدولار أو بالليرة.", signIn: "تسجيل الدخول", signOut: "تسجيل الخروج",
    chooseParent: "اختر حسابًا للتجربة المحلية", back: "رجوع", loading: "جاري التحميل…", retry: "أعد المحاولة",
    addExpense: "إضافة مصروف", monthView: "مصروف الشهر", month: "شهر الدفع", empty: "ما في مصاريف مسجّلة لهذا الشهر بعد.",
    monthTotal: "إجمالي المصروف بالدولار", paidByCurrency: "المدفوع بكل عملة",
    currencyName: { USD: "الدولار الأميركي", LBP: "الليرة اللبنانية" },
    spendingByCategory: "المصروف حسب الفئة", recentExpenses: "آخر المصاريف",
    amount: "المبلغ المدفوع", currency: "العملة", rate: "سعر الصرف (ليرة لكل دولار)", usdEquivalent: "المعادل بالدولار",
    category: "الفئة", chooseCategory: "اختر الفئة", payer: "دفع بواسطة", recorder: "سجّل بواسطة",
    date: "تاريخ الدفع", billingMonths: "أشهر الفاتورة", optional: "اختياري", from: "من", through: "إلى",
    billingHint: "أدخل الأشهر التي تغطّيها الفاتورة إذا وُجدت.", save: "حفظ المصروف", saving: "جاري الحفظ…",
    details: "تفاصيل المصروف", previousMonth: "الشهر السابق", nextMonth: "الشهر التالي", original: "المبلغ الأصلي",
    editExpense: "تصحيح المصروف", saveCorrection: "حفظ التصحيح", cancel: "إلغاء",
    correctionHistory: "سجلّ التصحيحات", previousValues: "القيم السابقة", none: "لا يوجد",
    voidExpense: "إبطال المصروف", voidConfirm: "إبطال هيدا المصروف؟",
    voidEffect: "بعد الإبطال، ما بينحسب الدفع ضمن المصروف، وبيضلّ سجلّ المصروف محفوظ.",
    voidReason: "سبب الإبطال", voidedExpense: "مصروف مُبطل",
    voidedBy: "أبطل المصروف", voidedAt: "تاريخ الإبطال", voidedExpenses: "المصاريف المُبطلة",
    noActiveExpenses: "ما في مصاريف فعّالة بهالشهر.",
    voidConflict: "تعدّل هيدا المصروف. سكّر النافذة لتشوف تفاصيله الحالية.",
  },
};

const errors: Record<ErrorCode, Record<Language, string>> = {
  "sign-in": { en: "Sign in to see your household expenses.", ar: "سجّل الدخول لعرض مصاريف البيت." },
  forbidden: { en: "This account cannot access household expenses.", ar: "هذا الحساب لا يستطيع الوصول إلى مصاريف البيت." },
  "not-found": { en: "This expense could not be found.", ar: "تعذّر العثور على هذا المصروف." },
  amount: { en: "Enter an amount greater than zero, with up to two decimal places.", ar: "أدخل مبلغًا أكبر من صفر مع منزلتين عشريتين كحدّ أقصى." },
  currency: { en: "Choose USD or LBP.", ar: "اختر الدولار أو الليرة." },
  rate: {
    en: "Enter a rate above zero in LBP per USD, with up to 12 digits before the decimal point and 6 after it.",
    ar: "أدخل سعر صرف أكبر من صفر بالليرة لكل دولار، مع ١٢ خانة قبل الفاصلة و٦ بعدها كحدّ أقصى.",
  },
  category: { en: "Choose an expense category.", ar: "اختر فئة المصروف." },
  payer: { en: "Choose who paid from your household.", ar: "اختر من دفع من أفراد البيت." },
  "payment-date": { en: "Enter a valid payment date.", ar: "أدخل تاريخ دفع صحيحًا." },
  "billing-months": { en: "Enter a starting month and a valid ending month if needed.", ar: "أدخل شهر البداية وشهر نهاية صحيحًا إذا لزم الأمر." },
  month: { en: "Choose a valid month.", ar: "اختر شهرًا صحيحًا." },
  request: { en: "This request could not be processed.", ar: "تعذّر تنفيذ هذا الطلب." },
  unavailable: { en: "Masroufna is unavailable right now. Try again.", ar: "مصروفنا غير متاح حاليًا. حاول مرة أخرى." },
  conflict: {
    en: "This expense was updated while you were editing. Cancel and reopen the correction to see the latest values.",
    ar: "تعدّل هذا المصروف خلال التصحيح. اضغط إلغاء وافتح التصحيح من جديد لعرض القيم الأحدث.",
  },
  "void-reason": { en: "Enter a reason for voiding this expense.", ar: "أدخل سبب إبطال هيدا المصروف." },
  voided: { en: "This expense has already been voided.", ar: "هيدا المصروف مبطل من قبل." },
};

export function errorMessage(code: unknown, lang: Language) {
  return typeof code === "string" && Object.hasOwn(errors, code)
    ? errors[code as ErrorCode][lang] : errors.unavailable[lang];
}

export const parentName = (parent: Parent, lang: Language) => lang === "ar" ? parent.nameAr : parent.name;
export const numberText = (value: string, lang: Language, options: Intl.NumberFormatOptions = {}) =>
  new Intl.NumberFormat(lang === "ar" ? "ar-LB" : "en-LB", { maximumFractionDigits: 2, ...options }).format(value as `${number}`);

export function dateToday() {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Beirut", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  return ["year", "month", "day"].map(kind => parts.find(part => part.type === kind)?.value).join("-");
}

export function readableDate(value: string, lang: Language, month = false) {
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-LB" : "en-LB", {
    timeZone: "UTC", year: "numeric", month: "long", ...(!month ? { day: "numeric" } : {}),
  }).format(new Date(`${month ? `${value}-01` : value}T00:00:00Z`));
}

export function readableBillingMonths({ from, through }: BillingMonths, lang: Language) {
  const start = readableDate(from, lang, true);
  return from === through ? start : `${start} – ${readableDate(through, lang, true)}`;
}

export function readableDateTime(value: string, lang: Language) {
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-LB" : "en-LB", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Beirut",
  }).format(new Date(value));
}

export function adjacentMonth(value: string, offset: number) {
  const date = new Date(`${value}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 7);
}
