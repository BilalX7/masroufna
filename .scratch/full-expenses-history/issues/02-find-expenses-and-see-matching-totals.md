# 02: Find Expenses and see matching totals

[Feature spec](../spec.md)

**What to build:** A parent can find Expenses using Lovable's search and filters and see how many records matched and how much was spent across the full filtered result set.

**Blocked by:** 01 — Open the private Expenses history.

**Status:** ready-for-agent

- [x] The toolbar has saved Note search and filters for Category, payment month, Recorder, and Paid or Voided status. It defaults to all records. The search matches a case-insensitive substring of a saved Note, and each active filter narrows the same results.
- [x] The month filter uses Payment Date. The person filter uses the original Recorder, including when another parent was the Payer.
- [x] Changing search or filters starts at the newest matching Expense. Load more appends older matches for the current search. When no rows match, the parent can clear the active filters and return to all Expenses.
- [x] The summary shows the count across all matches, including Voided Expenses and records still to load. Spending uses all matching Paid Payments. Lead with the Converted Total in USD and show original paid USD and LBP amounts. Use saved Payment Rates and round the Converted Total once after summing. Voided records add zero spending.
- [x] Opening Edit, Delete confirmation, or legacy details and returning preserves the search and selected filters. After a successful change, refresh the results and summary using those filters. Verify the toolbar, results, and summary in the Lovable desktop and phone layouts in both languages.
- [x] Integration tests exercise individual and combined filters, blank Notes, Recorder versus Payer, and household-scoped counts and totals. A 20 USD grocery Expense and a 900,000 LBP EDL Payment at 90,000 LBP per USD produce a 30.00 USD Converted Total. A matching Voided record increases the count and adds zero to spending, including when its row is still to load. A Voided-only view shows zero spending.

## Comments

Verified with local D1 integration tests and Chromium in both languages at desktop and phone widths. [Learning note](../../../docs/tickets/full-expenses-history/02-find-expenses-and-see-matching-totals.md)

