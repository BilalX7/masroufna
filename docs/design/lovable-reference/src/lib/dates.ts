/** Fixed "today" keeps mock data deterministic between server and browser renders. */
export const TODAY = "2026-12-10";
export const monthKey = (date: string) => date.slice(0, 7);
export const CURRENT_MONTH = monthKey(TODAY);

export function shiftMonth(key: string, delta: number) {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
export function daysInMonth(key: string) {
  const [y, m] = key.split("-").map(Number);
  return new Date(Date.UTC(y ?? 2026, m ?? 1, 0)).getUTCDate();
}
const loc = (lang: "ar" | "en") => (lang === "ar" ? "ar-LB-u-nu-latn" : "en-US");
export function formatMonth(key: string, lang: "ar" | "en", short = false) {
  const [y, m] = key.split("-").map(Number);
  return new Intl.DateTimeFormat(loc(lang), { month: short ? "short" : "long", year: short ? undefined : "numeric", timeZone: "UTC" })
    .format(new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, 1)));
}
export function formatDate(date: string, lang: "ar" | "en", withYear = false) {
  const [y, m, d] = date.split("-").map(Number);
  return new Intl.DateTimeFormat(loc(lang), { day: "numeric", month: "short", year: withYear ? "numeric" : undefined, timeZone: "UTC" })
    .format(new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1)));
}
export function addMonthsLabel(months: number, lang: "ar" | "en") {
  return formatMonth(shiftMonth(CURRENT_MONTH, months), lang);
}
