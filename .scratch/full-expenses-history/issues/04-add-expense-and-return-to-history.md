# 04: Add an Expense and return to the same history

[Feature spec](../spec.md)

**What to build:** A parent can open the existing Add Expense popup from either Home or Expenses, review the saved Expense, and return to the view they came from.

**Blocked by:** 02 — Find Expenses and see matching totals.

**Status:** ready-for-agent

- [x] The Lovable-style Add Expense button is available in the desktop sidebar and phone bottom bar on Home and Expenses. It opens the existing dialog over the originating view.
- [x] Closing the dialog returns the parent to the originating view. For Expenses, the search and selected filters are still in effect.
- [x] Saving uses the existing create operation and opens the new Expense details. Back returns the parent to Home or Expenses, according to where they opened Add Expense.
- [x] After saving from Expenses, the returned list shows updated records, count, and spending totals for the same filters. A new matching Expense contributes to the filtered view.
- [x] In a November-filtered history, a parent can record a December Expense, open its details immediately, and return to the same November results. Verify the flow on a desktop and a phone with English LTR and Arabic RTL navigation.

## Comments

Verified with local D1 and Chromium at desktop and phone widths in English and Arabic. [Learning note](../../../docs/tickets/full-expenses-history/04-add-expense-and-return-to-history.md)
