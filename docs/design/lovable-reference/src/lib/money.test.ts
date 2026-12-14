import { describe, expect, it } from "vitest";
import { formatLbp, formatUsd, makeMoney } from "./money";

describe("money", () => {
  it("keeps both amounts and the confirmed rate (USD entry)", () => {
    expect(makeMoney(200, "USD", 90_000)).toEqual({ usd: 200, lbp: 18_000_000, rate: 90_000, original: "USD" });
  });
  it("converts LBP entries with the given rate", () => {
    expect(makeMoney(3_000_000, "LBP", 90_000)).toEqual({ usd: 33.33, lbp: 3_000_000, rate: 90_000, original: "LBP" });
  });
  it("formats LBP with separators and no decimals", () => {
    expect(formatLbp(1234567.8)).toBe("1,234,568 L.L.");
  });
  it("formats USD", () => {
    expect(formatUsd(1250)).toBe("$1,250");
    expect(formatUsd(33.3)).toBe("$33.30");
  });
});
