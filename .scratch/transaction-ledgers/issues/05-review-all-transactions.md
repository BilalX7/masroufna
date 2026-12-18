# 05: Review All Transactions alongside Income and Expenses

[Feature spec](../spec.md)

**What to build:** One Transactions destination provides All, Expenses, and Income tabs using the shared read model and transaction actions.

**Blocked by:** 02 — Share the Transaction history and calculation contract. 03 — Review and filter the full Income history. 04 — Open the correct transaction form from the global plus.

**Status:** ready-for-agent

Implementation requires separate product owner approval.

## Acceptance Criteria

- [ ] Transactions navigation opens All by default and supports Expenses and Income tabs on desktop and mobile. The specific tabs preserve their appropriate filters, row content and summaries. The global plus opens the corresponding direct form on the type-specific tabs and the chooser on All.
- [ ] All shows Income and Expense Payments in one correctly ordered paginated ledger. Distinguish incoming and outgoing rows, group Category filters by type, support Note search, month, Recorder, and All/Active/Voided status, and provide clear filters and established empty/error states.
- [ ] Show the complete matching count, received and spent Converted Totals, original USD and LBP received/spent breakdowns, and Net Cash Flow. For a matching $2,000 Income and $1,200 expense, show $800 Net Cash Flow. Verify saved LBP rates and exact aggregate rounding for mixed-currency records. Legacy Voided records remain labeled and excluded from financial totals.
- [ ] Owners and Editors use source-specific add, correction, and confirmed deletion interactions. All active members can review source details and Correction history. Returning from details or actions restores the initiating tab and filters and updates matching results.
- [ ] Verify combined history and authorization at the local Worker boundary. Compare mobile and desktop responsive layouts, chooser interactions, and all tabs with the Lovable reference patterns in English and Arabic.
