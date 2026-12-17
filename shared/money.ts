import Decimal from "decimal.js";
import type { Expense } from "./expenses.ts";

const Money = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export const maxExchangeRateDecimals = 6;
export { maxExchangeRateDecimals as maxPaymentRateDecimals };
const amountDecimals = 2;
const maximumWholeDigits = 12;

export const latinDigits = (value: string) => value.replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) & 15));

function positiveDecimal(value: unknown, maximumDecimals: number): string | null {
  if (typeof value !== "string" || value.length > 64) return null;
  const normalized = latinDigits(value.trim())
    .replaceAll("٬", ",").replaceAll("٫", ".");
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(normalized)) return null;
  const [integer, fraction = ""] = normalized.replaceAll(",", "").split(".");
  if (integer.length > maximumWholeDigits || fraction.length > maximumDecimals) return null;
  const decimal = new Money(`${integer}.${fraction || "0"}`);
  return decimal.gt(0) ? decimal.toFixed() : null;
}

export const parseAmount = (value: unknown) => positiveDecimal(value, amountDecimals);
export const parseExchangeRate = (value: unknown) => positiveDecimal(value, maxExchangeRateDecimals);
export { parseExchangeRate as parsePaymentRate };

export function usdEquivalent(amount: string, rate: string | null): string {
  const value = new Money(amount);
  return (rate === null ? value : value.dividedBy(rate)).toFixed(amountDecimals);
}

export const compareAmounts = (left: string, right: string) => new Money(left).comparedTo(right);

function scaledInteger(value: string, places: number): bigint {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole + fraction.padEnd(places, "0"));
}

function formatMinorUnits(value: bigint): string {
  const digits = value.toString().padStart(amountDecimals + 1, "0");
  return `${digits.slice(0, -amountDecimals)}.${digits.slice(-amountDecimals)}`;
}

function greatestCommonDivisor(left: bigint, right: bigint): bigint {
  while (right !== 0n) [left, right] = [right, left % right];
  return left;
}

export function sumPayments(payments: Pick<Expense["payment"], "originalAmount" | "currency" | "rate">[]) {
  const original = { USD: 0n, LBP: 0n };
  const lbpByRate = new Map<string, bigint>();
  for (const { originalAmount, currency, rate } of payments) {
    const amount = scaledInteger(originalAmount, amountDecimals);
    original[currency] += amount;
    if (rate !== null) lbpByRate.set(rate, (lbpByRate.get(rate) ?? 0n) + amount);
  }

  // Track an exact fraction of a USD cent so repeating conversions can cross a rounding boundary together.
  let numerator = original.USD;
  let denominator = 1n;
  const rateScale = 10n ** BigInt(maxExchangeRateDecimals);
  for (const [rate, amount] of lbpByRate) {
    const rateUnits = scaledInteger(rate, maxExchangeRateDecimals);
    numerator = numerator * rateUnits + amount * rateScale * denominator;
    denominator *= rateUnits;
    const divisor = greatestCommonDivisor(numerator, denominator);
    numerator /= divisor;
    denominator /= divisor;
  }
  const roundedCents = (2n * numerator + denominator) / (2n * denominator);
  return {
    originalTotals: { USD: formatMinorUnits(original.USD), LBP: formatMinorUnits(original.LBP).replace(/\.?0+$/, "") },
    convertedTotal: formatMinorUnits(roundedCents),
  };
}
