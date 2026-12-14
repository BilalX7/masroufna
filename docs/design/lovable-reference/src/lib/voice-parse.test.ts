import { describe, expect, it } from "vitest";
import { parseSpeech } from "./voice-parse";

describe("parseSpeech", () => {
  it("parses an English dollar amount", () => {
    const p = parseSpeech("I bought something for 200 dollars");
    expect(p.amount).toBe(200);
    expect(p.currency).toBe("USD");
  });
  it("parses Arabic digits, millions and lira with a fuel category", () => {
    const p = parseSpeech("دفعت ٣ ملايين ليرة على البنزين");
    expect(p.amount).toBe(3_000_000);
    expect(p.currency).toBe("LBP");
    expect(p.categoryId).toBe("fuel");
  });
});
