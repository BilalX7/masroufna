import assert from "node:assert/strict";
import { test } from "node:test";
import { historyResultCount, numberText, readableDate, readableDateTime } from "../src/i18n/copy.ts";

test("Arabic expense amounts and dates display English digits without changing the date language", () => {
  assert.equal(numberText("90000"), "90,000");
  assert.equal(numberText("10", { minimumFractionDigits: 2 }), "10.00");

  const date = readableDate("2026-12-12", "ar");
  const dateTime = readableDateTime("2026-12-12T19:05:00.000Z", "ar");
  for (const formatted of [date, dateTime]) {
    assert.match(formatted, /\p{Script=Arabic}/u);
    assert.match(formatted, /2026/);
    assert.doesNotMatch(formatted, /[٠-٩۰-۹]/);
  }
  assert.match(date, /12/);
  assert.match(dateTime, /:05/);
});

test("Income ledger counts use Income terminology and English digits in both languages", () => {
  assert.equal(historyResultCount(1, "en", "income"), "1 income entry");
  assert.equal(historyResultCount(27, "en", "income"), "27 income entries");
  assert.equal(historyResultCount(27, "ar", "income"), "27 سجل دخل");
  assert.equal(historyResultCount(3, "ar", "income"), "3 سجلات دخل");
  assert.equal(historyResultCount(27, "en"), "27 expenses");
});

test("mixed ledger counts use Transaction terminology and English digits in both languages", () => {
  assert.equal(historyResultCount(1, "en", "all"), "1 transaction");
  assert.equal(historyResultCount(29, "en", "all"), "29 transactions");
  assert.equal(historyResultCount(29, "ar", "all"), "29 عملية");
  assert.equal(historyResultCount(3, "ar", "all"), "3 عمليات");
});
