# 02: Share the Transaction history and calculation contract

[Feature spec](../spec.md)

**What to build:** A Workspace-scoped Transaction read model represents Income and outgoing Payments from existing records and powers the current Expenses ledger, with filters, summaries, and pagination reusable by all three ledger views.

**Blocked by:** 01 — Categorize Income and show its USD equivalent.

**Status:** ready-for-agent

Implementation requires separate product owner approval.

## Acceptance Criteria

- [ ] Each Income entry is represented once as an incoming Transaction and each Expense Payment once as an outgoing Transaction. Type-qualified identifiers and links retain the source identities and all required read fields. Existing source records remain authoritative.
- [ ] The shared read applies Workspace and active Membership access checks, type, Note, effective-date month, type-qualified Category, Recorder, and applicable status filters. Older removed Recorders remain available for matching historical records.
- [ ] Transactions are ordered newest effective date first with stable creation and identity tie-breakers. Pagination reaches every matching entry, and count and summaries span the complete result set.
- [ ] Compute exact saved-rate totals from active entries, round aggregates once, and handle Net Cash Flow as the exact signed sum. Legacy Voided Expenses count as matches with zero contribution to financial totals. Cover a rounding boundary, mixed currencies, and records remaining on later pages.
- [ ] Existing Expense and Income APIs and mutation operations preserve their established behavior. Local Worker integration tests verify source Corrections, Deletes, role changes, Workspace isolation, and complete filtered summaries.
- [ ] The existing Expenses ledger consumes the shared history contract through its normal entry point and preserves its current filters, pagination, summary, and role-aware actions.
