import assert from "node:assert/strict";
import { test } from "node:test";
import { numberText, readableDate, readableDateTime } from "../src/copy.ts";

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
