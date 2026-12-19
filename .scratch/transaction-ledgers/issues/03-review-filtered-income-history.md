# 03: Review and filter the full Income history

[Feature spec](../spec.md)

**What to build:** The Income ledger matches the existing Expenses search, filters, layout, actions, and converted summary patterns using the shared Transaction read model.

**Blocked by:** 01 — Categorize Income and show its USD equivalent. 02 — Share the Transaction history and calculation contract.

**Status:** ready-for-agent

Product owner approved implementation. Complete and reviewed.

## Acceptance Criteria

- [x] Income opens across all months, newest first, with case-insensitive Note search and Category, month, and Recorder filters. Clear filters restores full history. Fit the existing desktop and mobile ledger styles, including loading, error/retry, empty and no-matching-results states.
- [x] Load more appends older matching rows. Filter changes restart paging. Show the complete matching count, converted USD received total, and original received USD and LBP totals, including matches still to load.
- [x] Rows display the Category, original amount, any LBP USD equivalent, date, Note, and Recorder. All active Workspace members can open the saved details and Correction history. Owners and Editors have working correction and confirmed deletion actions. Viewers have read-only access.
- [x] Corrections and deletions refresh matches and totals. Saving allows review of the updated entry even if it falls outside the active filters, and returning preserves those filters.
- [x] Local Worker and browser checks cover mixed categories and currencies, filter combinations, legacy Uncategorized entries, permissions, and responsive English and Arabic layouts against the approved Expenses reference.

## Comments

Implemented in `fd3c835`, with Standards review and responsive refinements in `a5c0497`. Spec review found zero issues. The Standards findings were repaired and checked by the primary agent after the review agent reached its usage limit. All 69 tests, type checking and the production build passed. Local Chromium verified Income and existing Expenses filters, summaries, paging, source actions, read-only Viewer access, concurrent deletion confirmation, retry and responsive English and Arabic layouts, including a 320px high-value Income check. Temporary verification entries were removed. [Learning note](../../../docs/tickets/transaction-ledgers/03-review-filtered-income-history.md)
