# 11: Review and filter all financial movements

[Feature spec](../spec.md)

**What to build:** Workspace members can review a single coherent All Transactions ledger across Income, Expense Payments, Transfers, Currency Exchanges and Balance Adjustments, filter by Wallet and movement type, and reconcile the displayed records with accurate cash-flow summaries and Wallet history.

**Blocked by:** 10 — Archive, restore and delete Wallets.
**Status:** ready-for-agent

Complete and reviewed.

## Acceptance Criteria

- [x] Complete the shared All Transactions experience with clearly differentiated Income, Expense Payment, Transfer, Currency Exchange and Balance Adjustment rows, stable type-qualified identities, effective date and creation-order tie-breaks, Wallet associations, original amounts and relevant details. Show one row per Transfer or Currency Exchange and matching signed entries in each affected Wallet history.
- [x] Add Wallet and movement-type filters alongside established search, month, Recorder, Category and status filtering. Match a Wallet on either side of a Transfer or Currency Exchange, include historical and archived Wallet associations, and identify unlinked legacy records. Category filters match the corresponding categorized Income and Payments; active status includes recorded internal movements, while Voided matches the legacy records.
- [x] Combine filters, reset pagination when they change, and calculate matching record count and financial summaries across the complete matching set beyond the loaded page. Preserve chronological ordering, source details, filtering context, navigation, clear filters, loading, no-match and retry states.
- [x] All Transactions Income, spending, original-currency breakdowns and Net Cash Flow use the preserved exact external cash-flow calculation, including Historical Transactions and separate fee Expenses. Opening Balances, Transfers, Currency Exchanges, Balance Adjustments and legacy Voided Payments contribute zero to those financial totals.
- [x] Retain the Income and Expenses tabs, their existing filters, financial summaries, details, Correction and deletion behavior. Wallet details show Opening Balance and relevant Corrections, signed movements, historical inclusion indicators, archive state and source-specific actions.
- [x] Verify the combined ledger and Wallet histories for all three active roles, Workspace isolation, stale access changes, filtered totals over pagination, source/destination matching, archived/historical links, searches and date ordering, and report preservation after Corrections and deletion through the existing integration-test boundary.
- [x] Review the integrated approved feature through the normal application entry points in English LTR and Arabic RTL on desktop and mobile, including the Lovable reference patterns, localized shared action feedback, setup, Wallet management, both original Transaction types, internal movements and filtering. Run the established tests, type checking and production build.

## Comments

Implemented in `ecbc661`, with review fixes in `05c79de`. Eleven focused Worker/D1 tests passed, and the three ledger regressions passed again after review. Type checking, the production build, and English desktop and Arabic mobile walkthroughs passed. [Learning note](../../../docs/tickets/wallets-and-balances/11-review-and-filter-all-financial-movements.md)
