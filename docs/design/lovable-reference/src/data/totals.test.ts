import { describe, expect, it } from "vitest";
import { inMonth, sumUsd } from "./queries";
import type { Expense } from "./types";

const base: Expense = { id: "1", date: "2026-12-03", categoryId: "fuel", note: "", usd: 50, lbp: 4_500_000, rate: 90_000, originalCurrency: "USD", recordedBy: "p1", status: "paid" };

describe("totals", () => {
  it("excludes voided expenses", () => {
    expect(sumUsd([base, { ...base, id: "2", status: "voided" }])).toBe(50);
  });
  it("counts an expense in the month it was paid", () => {
    expect(inMonth([base, { ...base, id: "2", date: "2026-11-30" }], "2026-12")).toHaveLength(1);
  });
});
