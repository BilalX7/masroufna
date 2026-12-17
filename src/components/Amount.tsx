import type { Currency } from "../../shared/expenses.ts";
import { maxExchangeRateDecimals } from "../../shared/money.ts";
import { numberText } from "../copy.ts";
import { cn } from "../lib/utils.ts";

export function Amount({ value, currency, minimumFractionDigits = 0, className }: {
  value: string; currency: Currency; minimumFractionDigits?: number; className?: string;
}) {
  return <bdi dir="ltr" className={cn("numerals whitespace-nowrap", className)}>
    {numberText(value, { minimumFractionDigits })}{"\u00a0"}{currency}
  </bdi>;
}

export function ExchangeRate({ value }: { value: string }) {
  return <bdi dir="ltr" className="numerals money">{numberText(value, { maximumFractionDigits: maxExchangeRateDecimals })}</bdi>;
}
