import Decimal from "decimal.js";
import type { Expense } from "./expenses.ts";

const Money = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export const maxExchangeRateDecimals = 6;
const amountDecimals = 2;
const maximumWholeDigits = 12;

export const latinDigits = (value: string) => value.replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) & 15));

function boundedDecimal(value: unknown, maximumDecimals: number, allowZero = false): string | null {
  if (typeof value !== "string" || value.length > 64) return null;
  const normalized = latinDigits(value.trim())
    .replaceAll("٬", ",").replaceAll("٫", ".");
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(normalized)) return null;
  const [integer, fraction = ""] = normalized.replaceAll(",", "").split(".");
  if (integer.length > maximumWholeDigits || fraction.length > maximumDecimals) return null;
  const decimal = new Money(`${integer}.${fraction || "0"}`);
  return (allowZero ? decimal.gte(0) : decimal.gt(0)) ? decimal.toFixed() : null;
}

export const parseAmount = (value: unknown) => boundedDecimal(value, amountDecimals);
export const parseOpeningBalance = (value: unknown) => boundedDecimal(value, amountDecimals, true);
export const parseExchangeRate = (value: unknown) => boundedDecimal(value, maxExchangeRateDecimals);

export function effectiveExchangeRate(sentAmount: string, sentCurrency: Expense["payment"]["currency"], receivedAmount: string) {
  const [lbp, usd] = sentCurrency === "USD" ? [receivedAmount, sentAmount] : [sentAmount, receivedAmount];
  const rate = new Money(lbp).dividedBy(usd);
  return rate.toDecimalPlaces(Math.max(maxExchangeRateDecimals, 5 - rate.e)).toFixed();
}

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
  const digits = (value < 0n ? -value : value).toString().padStart(amountDecimals + 1, "0");
  return `${value < 0n ? "-" : ""}${digits.slice(0, -amountDecimals)}.${digits.slice(-amountDecimals)}`;
}

function greatestCommonDivisor(left: bigint, right: bigint): bigint {
  while (right !== 0n) [left, right] = [right, left % right];
  return left < 0n ? -left : left;
}

export const nativeMinorUnits = (amount: string) => scaledInteger(amount, amountDecimals);
export const formatNativeMinorUnits = (amount: bigint) => formatMinorUnits(amount).replace(/\.0+$|(?<=\.\d)0$/, "");

export function sumNativeAmounts(amounts: string[]): string {
  return formatNativeMinorUnits(amounts.reduce((total, amount) => total + nativeMinorUnits(amount), 0n));
}

type OriginalMoney = Pick<Expense["payment"], "originalAmount" | "currency" | "rate">;

function exactTotals(payments: OriginalMoney[]) {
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
  return { original, numerator, denominator };
}

function roundedMinorUnits(numerator: bigint, denominator: bigint): bigint {
  const sign = numerator < 0n ? -1n : 1n;
  return sign * ((2n * numerator * sign + denominator) / (2n * denominator));
}

function formatTotals({ original, numerator, denominator }: ReturnType<typeof exactTotals>) {
  return {
    originalTotals: { USD: formatMinorUnits(original.USD), LBP: formatMinorUnits(original.LBP).replace(/\.?0+$/, "") },
    convertedTotal: formatMinorUnits(roundedMinorUnits(numerator, denominator)),
  };
}

export function sumPayments(payments: OriginalMoney[]) {
  return formatTotals(exactTotals(payments));
}

export function budgetProgress(spent: string, limit: string) {
  const spentCents = scaledInteger(spent, amountDecimals);
  const limitCents = scaledInteger(limit, amountDecimals);
  const remaining = limitCents - spentCents;
  return {
    status: remaining < 0n ? "over" : remaining === 0n ? "atLimit" : "remaining",
    difference: formatMinorUnits(remaining < 0n ? -remaining : remaining),
    percent: remaining <= 0n ? 100 : Number(spentCents * 10_000n / limitCents) / 100,
  } as const;
}

export function summarizeCashFlow(incoming: OriginalMoney[], outgoing: OriginalMoney[]) {
  const received = exactTotals(incoming);
  const spent = exactTotals(outgoing);
  const numerator = received.numerator * spent.denominator - spent.numerator * received.denominator;
  const denominator = received.denominator * spent.denominator;
  return {
    received: formatTotals(received),
    spent: formatTotals(spent),
    netCashFlow: formatMinorUnits(roundedMinorUnits(numerator, denominator)),
  };
}
