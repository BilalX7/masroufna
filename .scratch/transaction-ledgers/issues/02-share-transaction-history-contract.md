# 02: Share the Transaction history and calculation contract

[Feature spec](../spec.md)

**What to build:** A Workspace-scoped Transaction read model represents Income and outgoing Payments from existing records and powers the current Expenses ledger, with filters, summaries, and pagination reusable by all three ledger views.

**Blocked by:** 01 — Categorize Income and show its USD equivalent.

**Status:** ready-for-agent

Product owner approved implementation. Complete and reviewed.

## Acceptance Criteria

- [x] Each Income entry is represented once as an incoming Transaction and each Expense Payment once as an outgoing Transaction. Type-qualified identifiers and links retain the source identities and all required read fields. Existing source records remain authoritative.
- [x] The shared read applies Workspace and active Membership access checks, type, Note, effective-date month, type-qualified Category, Recorder, and applicable status filters. Older removed Recorders remain available for matching historical records.
- [x] Transactions are ordered newest effective date first with stable creation and identity tie-breakers. Pagination reaches every matching entry, and count and summaries span the complete result set.
- [x] Compute exact saved-rate totals from active entries, round aggregates once, and handle Net Cash Flow as the exact signed sum. Legacy Voided Expenses count as matches with zero contribution to financial totals. Cover a rounding boundary, mixed currencies, and records remaining on later pages.
- [x] Existing Expense and Income APIs and mutation operations preserve their established behavior. Local Worker integration tests verify source Corrections, Deletes, role changes, Workspace isolation, and complete filtered summaries.
- [x] The existing Expenses ledger consumes the shared history contract through its normal entry point and preserves its current filters, pagination, summary, and role-aware actions.

## Comments

Implemented in `95117c4`, with the two Standards review refinements in `8734cea`. Spec review found zero issues. The original full run detected a legacy Expense-only schema compatibility regression, which was repaired before the implementation commit. All 67 tests, type checking, and the production build passed after the review refinements. Local Chromium verified the existing filtered Expenses ledger, paging, summaries, permissions, and responsive English/Arabic layouts. The temporary test entries were removed and the local Expense and Transaction read responses agree after review. [Learning note](../../../docs/tickets/transaction-ledgers/02-share-transaction-history-contract.md)
