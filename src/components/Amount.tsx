import type { Currency, Language } from "../../shared/expenses.ts";
import { numberText } from "../copy.ts";
import { cn } from "../lib/utils.ts";

export function Amount({ value, currency, lang, minimumFractionDigits = 0, className }: {
  value: string; currency: Currency; lang: Language; minimumFractionDigits?: number; className?: string;
}) {
  return <bdi dir="ltr" className={cn("numerals whitespace-nowrap", className)}>
    {numberText(value, lang, { minimumFractionDigits })}{"\u00a0"}{currency}
  </bdi>;
}
