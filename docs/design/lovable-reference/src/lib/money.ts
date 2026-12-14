export type Currency = "USD" | "LBP";

export const DEFAULT_RATE = 90_000;

/** Every amount keeps both original values plus the rate confirmed at entry time. */
export interface Money {
  usd: number;
  lbp: number;
  rate: number;
  original: Currency;
}

export const round2 = (n: number) => Math.round(n * 100) / 100;

export const usdToLbp = (usd: number, rate: number) => Math.round(usd * rate);
export const lbpToUsd = (lbp: number, rate: number) => (rate > 0 ? round2(lbp / rate) : 0);

export function makeMoney(amount: number, currency: Currency, rate: number): Money {
  if (currency === "USD") {
    return { usd: round2(amount), lbp: usdToLbp(amount, rate), rate, original: "USD" };
  }
  return { usd: lbpToUsd(amount, rate), lbp: Math.round(amount), rate, original: "LBP" };
}

export function formatUsd(n: number, opts: { compact?: boolean; decimals?: boolean } = {}) {
  const abs = Math.abs(n);
  if (opts.compact && abs >= 10_000) {
    return (n < 0 ? "-" : "") + "$" + new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(abs);
  }
  const showDecimals = opts.decimals ?? !Number.isInteger(round2(n));
  return (n < 0 ? "-" : "") + "$" + new Intl.NumberFormat("en-US", {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(abs);
}

/** LBP: thousands separators, never decimals. */
export function formatLbp(n: number, lang: "ar" | "en" = "en", opts: { compact?: boolean } = {}) {
  const rounded = Math.round(n);
  const unit = lang === "ar" ? "ل.ل." : "L.L.";
  if (opts.compact && Math.abs(rounded) >= 1_000_000) {
    const m = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(rounded / 1_000_000);
    return lang === "ar" ? `${m} مليون ${unit}` : `${m}M ${unit}`;
  }
  return `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(rounded)} ${unit}`;
}

export function formatRate(rate: number, lang: "ar" | "en" = "en") {
  return `1$ = ${formatLbp(rate, lang)}`;
}
