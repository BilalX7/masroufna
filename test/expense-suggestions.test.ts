import assert from "node:assert/strict";
import { test } from "node:test";
import { suggestExpense } from "../src/expense-suggestions.ts";

test("a Lebanese Arabic phrase suggests the amount, currency, and category for a fuel Expense", () => {
  assert.deepEqual(suggestExpense("دفعت ٣ ملايين ليرة على البنزين"), {
    amount: "3000000", currency: "LBP", category: "fuel",
  });
});

test("an omitted or conflicting currency stays unselected", () => {
  assert.deepEqual(suggestExpense("300 for fuel"), { amount: "300", category: "fuel" });
  assert.deepEqual(suggestExpense("300 USD or LBP for fuel"), { amount: "300", category: "fuel" });
});

test("an English phrase maps to a Category in Masroufna and ambiguous amounts are left out", () => {
  assert.deepEqual(suggestExpense("I paid $42.50 for the school bus"), {
    amount: "42.5", currency: "USD", category: "school-bus",
  });
  assert.deepEqual(suggestExpense("50 or 60 dollars for groceries"), {
    currency: "USD", category: "groceries",
  });
  assert.deepEqual(suggestExpense("groceries or fuel"), {});
});

test("common compound number words from speech recognition are interpreted in both languages", () => {
  assert.deepEqual(suggestExpense("twenty-five dollars for fuel"), {
    amount: "25", currency: "USD", category: "fuel",
  });
  assert.deepEqual(suggestExpense("دفعت خمسة وعشرين دولار عالبنزين"), {
    amount: "25", currency: "USD", category: "fuel",
  });
});

test("Lebanese half-million phrases preserve the complete amount", () => {
  for (const [phrase, amount] of [
    ["دفعت مليون ونص ليرة عالبنزين", "1500000"],
    ["دفعت مليونين و نصف ليرة عالبنزين", "2500000"],
    ["دفعت ٣ ملايين ونص ليرة عالبنزين", "3500000"],
    ["دفعت نص مليون ليرة عالبنزين", "500000"],
  ]) {
    assert.deepEqual(suggestExpense(phrase), { amount, currency: "LBP", category: "fuel" }, phrase);
  }
});

test("quick entry recognizes the added Categories alongside specific school Expenses", () => {
  const cases = [
    ["$20 for education", "education"],
    ["$20 for a shirt", "clothing"],
    ["٢٠ دولار على الأثاث", "home"],
    ["٢٠ دولار عالهدية", "family"],
    ["$20 for savings", "savings"],
    ["$20 for the school bus", "school-bus"],
  ];

  for (const [phrase, category] of cases) {
    assert.equal(suggestExpense(phrase).category, category, phrase);
  }
});
