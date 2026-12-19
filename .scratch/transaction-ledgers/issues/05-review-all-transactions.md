# 05: Review All Transactions alongside Income and Expenses

[Feature spec](../spec.md)

**What to build:** One Transactions destination provides All, Expenses, and Income tabs using the shared read model and transaction actions.

**Blocked by:** 02 — Share the Transaction history and calculation contract. 03 — Review and filter the full Income history. 04 — Open the correct transaction form from the global plus.

**Status:** ready-for-agent

Product owner approved implementation. Complete and reviewed.

## Acceptance Criteria

- [x] Transactions navigation opens All by default and supports Expenses and Income tabs on desktop and mobile. The specific tabs preserve their appropriate filters, row content and summaries. The global plus opens the corresponding direct form on the type-specific tabs and the chooser on All.
- [x] All shows Income and Expense Payments in one correctly ordered paginated ledger. Distinguish incoming and outgoing rows, group Category filters by type, support Note search, month, Recorder, and All/Active/Voided status, and provide clear filters and established empty/error states.
- [x] Show the complete matching count, received and spent Converted Totals, original USD and LBP received/spent breakdowns, and Net Cash Flow. For a matching $2,000 Income and $1,200 expense, show $800 Net Cash Flow. Verify saved LBP rates and exact aggregate rounding for mixed-currency records. Legacy Voided records remain labeled and excluded from financial totals.
- [x] Owners and Editors use source-specific add, correction, and confirmed deletion interactions. All active members can review source details and Correction history. Returning from details or actions restores the initiating tab and filters and updates matching results.
- [x] Verify combined history and authorization at the local Worker boundary. Compare mobile and desktop responsive layouts, chooser interactions, and all tabs with the Lovable reference patterns in English and Arabic.

## Comments

Implemented in `d756591` and Standards refinements in `1610f43`. Spec review found zero findings and the focused Standards rereview confirmed all three findings resolved. All 70 tests, type checking and the production build passed on the final code. Local Chromium verified the $800 Net Cash Flow example, 29 matching mixed rows with pagination, grouped filters and legacy Voids, exact rounding, tab/filters and source actions, chooser, Owner/Editor/Viewer roles, error/retry and empty states, and 320px large-value and desktop/mobile English/Arabic layouts against the approved design. Temporary records were removed. All five Transaction Ledgers tickets are complete. [Learning note](../../../docs/tickets/transaction-ledgers/05-review-all-transactions.md)
