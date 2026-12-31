import { Copy } from "lucide-react";
import { useEffect, useState } from "react";
import type { Language } from "../../../shared/expenses.ts";
import type { PreviousBudgetOffer } from "../../../shared/monthly-budgets.ts";
import { api } from "../../lib/api.ts";
import { Button } from "../../components/ui.tsx";
import { copy, readableDate } from "../../i18n/copy.ts";

export function usePreviousBudgetCopy(month: string, enabled: boolean) {
  const [offer, setOffer] = useState<PreviousBudgetOffer | null>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const request = new AbortController();
    setOffer(undefined);
    api.previousMonthlyBudget(month, request.signal).then(
      result => { if (!request.signal.aborted) setOffer(result); },
      () => { if (!request.signal.aborted) setOffer(null); },
    );
    return () => request.abort();
  }, [month, enabled, attempt]);

  return { offer, setOffer, retry: () => setAttempt(previous => previous + 1) };
}

export const previousBudgetCopy = {
  en: {
    action: "Copy previous month",
    copying: "Copying…",
    checking: "Checking the previous month…",
    earliest: "There is no earlier month to copy. You can enter limits manually.",
    empty: "The previous month has no eligible limits to copy. You can enter limits manually.",
    planned: "This month already has saved limits. Review the saved budget to continue.",
    unavailable: "Could not load the previous month’s budget. You can still enter limits manually.",
    hint: "Copy the limits into this draft. Use Save budget to apply them.",
    copied: "Limits copied to draft",
    failed: "Could not copy the previous month’s budget",
    replace: "Replace your draft?",
    replaceDetail: "Copying the previous month will replace the amounts you entered in this draft.",
  },
  ar: {
    action: "نسخ ميزانية الشهر السابق",
    copying: "جارٍ النسخ…",
    checking: "جارٍ التحقّق من ميزانية الشهر السابق…",
    earliest: "ما في شهر أقدم للنسخ. فيك تدخل الحدود يدوياً.",
    empty: "ما في حدود قابلة للنسخ من الشهر السابق. فيك تدخل الحدود يدوياً.",
    planned: "هيدا الشهر فيه حدود محفوظة. راجع الميزانية المحفوظة لتكمّل.",
    unavailable: "تعذّر تحميل ميزانية الشهر السابق. فيك تدخل الحدود يدوياً.",
    hint: "انسخ الحدود إلى هيدي المسودة. اضغط حفظ الميزانية لتطبيقها.",
    copied: "تمّ نسخ الحدود إلى المسودة",
    failed: "تعذّر نسخ ميزانية الشهر السابق",
    replace: "استبدال المسودة؟",
    replaceDetail: "نسخ ميزانية الشهر السابق رح يستبدل المبالغ اللي دخلتها بهيدي المسودة.",
  },
};

export function PreviousBudgetCopy({ lang, offer, disabled, copying, onCopy, onRetry, onReview, reviewLabel }: {
  lang: Language; offer: PreviousBudgetOffer | null | undefined;
  disabled: boolean; copying: boolean; onCopy: () => void; onRetry: () => void; onReview: () => void; reviewLabel: string;
}) {
  const t = previousBudgetCopy[lang];
  if (offer === undefined) return <p role="status" className="text-sm text-muted-foreground">{t.checking}</p>;
  if (offer === null) return <div className="flex flex-wrap items-center gap-2">
    <p role="alert" className="text-sm text-destructive">{t.unavailable}</p>
    <Button type="button" variant="outline" className="rounded-full" disabled={disabled} onClick={onRetry}>{copy[lang].retry}</Button>
  </div>;
  if (offer.status !== "ready") return <div className="flex flex-wrap items-center gap-2">
    <p role="status" className="text-sm text-muted-foreground">{t[offer.status]}</p>
    {offer.status === "planned" && <Button type="button" variant="outline" className="rounded-full" disabled={disabled} onClick={onReview}>{reviewLabel}</Button>}
  </div>;
  return <div className="grid gap-2 rounded-xl bg-gold-soft p-3">
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <Button type="button" variant="outline" className="rounded-full" disabled={disabled} onClick={onCopy}>
        <Copy size={16} strokeWidth={1.8} aria-hidden />{copying ? t.copying : t.action}
      </Button>
      <time dateTime={offer.sourceMonth} dir="ltr" className="money text-sm"><bdi>{readableDate(offer.sourceMonth, lang, true)}</bdi></time>
    </div>
    <p className="text-sm text-muted-foreground">{t.hint}</p>
  </div>;
}
