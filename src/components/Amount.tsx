import type { Currency, Language } from "../../shared/expenses.ts";
import { maxExchangeRateDecimals, usdEquivalent } from "../../shared/money.ts";
import { copy, numberText } from "../i18n/copy.ts";
import { cn } from "../lib/utils.ts";

export function Amount({ value, currency, minimumFractionDigits = 0, signDisplay, className, localizedCurrency }: {
  value: string; currency: Currency; minimumFractionDigits?: number; signDisplay?: Intl.NumberFormatOptions["signDisplay"]; className?: string;
  localizedCurrency?: Language;
}) {
  return <bdi dir="ltr" className={cn("numerals whitespace-nowrap", className)}>
    {localizedCurrency ? numberText(value, { style: "currency", currency, minimumFractionDigits, signDisplay }, localizedCurrency)
      : <>{numberText(value, { minimumFractionDigits, signDisplay })}{"\u00a0"}<span className="whitespace-nowrap">{currency}</span></>}
  </bdi>;
}

export function ExchangeRate({ value }: { value: string }) {
  return <bdi dir="ltr" className="numerals money">{numberText(value, { maximumFractionDigits: maxExchangeRateDecimals })}</bdi>;
}

export function EffectiveExchangeRate({ value }: { value: string }) {
  return <bdi dir="ltr" className="money numerals">{numberText(value, { maximumFractionDigits: value.split(".")[1]?.length ?? 0 })} LBP / USD</bdi>;
}

export function UsdEquivalentPreview({ amount, rate, lang }: { amount: string; rate: string; lang: Language }) {
  return <div className="expense-equivalence flex flex-wrap items-baseline justify-between gap-2 rounded-lg bg-sage-soft px-3 py-2 text-primary" role="status">
    <span className="text-sm">{copy[lang].usdEquivalent}</span>
    <Amount value={usdEquivalent(amount, rate)} currency="USD" minimumFractionDigits={2} className="money font-bold" />
  </div>;
}
