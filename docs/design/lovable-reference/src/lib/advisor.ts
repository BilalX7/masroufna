/** Mock "Ask Masroufna" reasoning: affordability from goal price, months and household surplus. */
export type Verdict = "yes" | "notYet" | "possible";
export interface AdvisorAnswer {
  verdict: Verdict;
  priceUsd: number;
  months: number;
  monthlyNeeded: number;
  surplus: number;
  monthsAtCurrentPace: number;
  projection: { m: number; saved: number; target: number }[];
}

const toLatin = (s: string) => s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));

export function answerQuestion(q: string, surplus: number, alreadySaved = 0): AdvisorAnswer | null {
  const s = toLatin(q).replace(/,/g, "");
  const price = s.match(/(\d+(?:\.\d+)?)\s*(k|الف|ألف)?\s*(\$|dollars?|دولار)?/i);
  if (!price?.[1]) return null;
  let priceUsd = Number(price[1]);
  if (price[2]) priceUsd *= 1000;
  const monthsMatch = s.match(/(\d+)\s*(months?|اشهر|أشهر|شهر|شهور)/i);
  const months = monthsMatch?.[1] ? Number(monthsMatch[1]) : 0;
  if (monthsMatch?.[1] && Number(monthsMatch[1]) === priceUsd) return null;
  const remaining = Math.max(0, priceUsd - alreadySaved);
  const monthsAtCurrentPace = surplus > 0 ? Math.ceil(remaining / surplus) : 99;
  const horizon = months || monthsAtCurrentPace;
  const monthlyNeeded = Math.ceil(remaining / Math.max(1, horizon));
  const verdict: Verdict = !months ? "possible" : monthlyNeeded <= surplus ? "yes" : monthlyNeeded <= surplus * 1.5 ? "possible" : "notYet";
  const span = Math.max(horizon, monthsAtCurrentPace, 3);
  const projection = Array.from({ length: Math.min(span, 24) + 1 }, (_, m) => ({ m, saved: Math.min(priceUsd, alreadySaved + surplus * m), target: priceUsd }));
  return { verdict, priceUsd, months: horizon, monthlyNeeded, surplus, monthsAtCurrentPace, projection };
}
