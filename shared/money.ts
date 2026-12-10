import Decimal from "decimal.js";

const Money = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export function positiveDecimal(value: unknown, maximumDecimals: number): string | null {
  if (typeof value !== "string" || value.length > 64) return null;
  const normalized = value.trim().replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) & 15))
    .replaceAll("٬", ",").replaceAll("٫", ".");
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(normalized)) return null;
  const [integer, fraction = ""] = normalized.replaceAll(",", "").split(".");
  if (integer.length > 12 || fraction.length > maximumDecimals) return null;
  const decimal = new Money(`${integer}.${fraction || "0"}`);
  return decimal.gt(0) ? decimal.toFixed() : null;
}

export function usdEquivalent(amount: string, rate: string | null): string {
  const value = new Money(amount);
  return (rate === null ? value : value.dividedBy(rate)).toFixed(2);
}
